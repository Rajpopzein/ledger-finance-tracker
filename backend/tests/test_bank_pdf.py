import asyncio
import io
from decimal import Decimal
from tempfile import SpooledTemporaryFile

import pytest
from fastapi import Request, UploadFile
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from backend.app.bank_imports import commit_bank_statement
from backend.app.db import Base
from backend.app.main import preview
from backend.app.models import Account, ImportPreview, Transaction, User
from backend.app.reprocess import reprocess_statement
from backend.app.services.importer import parse_statement


def statement_pdf(password=None, lines=None):
    writer = PdfWriter()
    page = writer.add_blank_page(width=760, height=500)
    font = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"),
        NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Courier"),
    })
    page[NameObject("/Resources")] = DictionaryObject({
        NameObject("/Font"): DictionaryObject({NameObject("/F1"): font}),
    })
    if lines is None:
        lines = [
            f"{'Date':<14}{'Narration':<24}{'Ref No':<15}{'Withdrawal':>15}{'Deposit':>15}{'Balance':>15}",
            f"{'01/12/2026':<14}{'Groceries':<24}{'REF-100':<15}{'500.25':>15}{'':>15}{'9,499.75':>15}",
            f"{'03/12/2026':<14}{'Salary':<24}{'REF-101':<15}{'':>15}{'50,000.00':>15}{'59,499.75':>15}",
        ]
    stream = DecodedStreamObject()
    stream.set_data(("BT /F1 10 Tf 25 460 Td 15 TL " + " T* ".join(f"({line}) Tj" for line in lines) + " ET").encode())
    page[NameObject("/Contents")] = stream
    if password is not None:
        writer.encrypt(password, algorithm="AES-256")
    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()


@pytest.mark.parametrize("password", [None, "Statement-123"])
def test_bank_pdf_preserves_debit_credit_and_reference(password):
    rows = parse_statement("statement.PDF", statement_pdf(password), password)
    assert [(row["direction"], row["amount"], row["bank_ref"]) for row in rows] == [
        ("debit", Decimal("500.25"), "REF-100"),
        ("credit", Decimal("50000.00"), "REF-101"),
    ]


def test_bank_pdf_rejects_missing_or_wrong_password_and_accepts_retry():
    content = statement_pdf(" Statement-123 ")
    with pytest.raises(ValueError, match="PDF_PASSWORD_REQUIRED"):
        parse_statement("statement.pdf", content)
    with pytest.raises(ValueError, match="PDF_PASSWORD_INVALID"):
        parse_statement("statement.pdf", content, "Statement-123")
    assert len(parse_statement("statement.pdf", content, " Statement-123 ")) == 2


@pytest.mark.parametrize(("lines", "message"), [([], "no selectable text"), (["Bank Statement"], "supported transaction table")])
def test_bank_pdf_rejects_scans_and_unknown_layouts(lines, message):
    with pytest.raises(ValueError, match=message):
        parse_statement("statement.pdf", statement_pdf(lines=lines))



def test_encrypted_pdf_works_in_preview_commit_and_reprocess():
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    password = "Some PDF password"
    content = statement_pdf(password)
    request = Request({"type": "http", "state": {"auth": {"role": "user", "sub": 1}}})

    def upload():
        file = SpooledTemporaryFile()
        file.write(content)
        file.seek(0)
        return UploadFile(filename="statement.pdf", file=file)

    with Session(engine) as db:
        db.add(User(id=1, email="bank@example.test", handle="bank", name="Bank",
                    password_hash="unused", password_salt="unused"))
        db.add(Account(id=1, user_id=1, name="Account", type="bank", institution="Bank"))
        db.commit()

        result = asyncio.run(preview(request, 1, upload(), password, db))
        assert result["new"] == 2
        assert password not in db.scalar(select(ImportPreview.payload_json))

        result = asyncio.run(commit_bank_statement(request, 1, upload(), password, db))
        assert result["inserted"] == 2

        result = asyncio.run(reprocess_statement(request, 1, upload(), password, db))
        assert result["replaced"] == result["inserted"] == 2
        assert {row.bank_ref for row in db.scalars(select(Transaction))} == {"REF-100", "REF-101"}
    engine.dispose()
