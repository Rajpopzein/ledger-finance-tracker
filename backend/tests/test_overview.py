import asyncio
from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
from fastapi import HTTPException, Request
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import Session

from backend.app import main
from backend.app.db import Base
from backend.app.models import AIConversation, AISetting, AvailableBalance, BalanceSnapshot, Transaction, User
from backend.app.schemas import AIQuestion, LedgerClarification


@pytest.fixture
def ledger():
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        for user_id in (1, 2):
            db.add(User(
                id=user_id, name=f"User {user_id}", handle=f"user_{user_id}",
                email=f"user{user_id}@example.com", password_salt="salt", password_hash="hash",
            ))
        db.add(AISetting(user_id=1, provider="local", model="test"))
        for tx_id, user_id, amount, status, kind, when in (
            (1, 1, 100, "manual", "expense", datetime(2025, 12, 9)),
            (2, 1, 250, "pending", "expense", datetime(2025, 12, 10)),
            (3, 1, 200, "verified", "credit_card_payment", datetime(2025, 12, 10)),
            (4, 2, 900, "pending", "expense", datetime(2025, 12, 10)),
            (5, 1, 500, "verified", "expense", datetime(2099, 1, 1)),
            (6, 1, 80, "manual", "expense", datetime(2025, 11, 8)),
            (7, 1, 400, "manual", "expense", datetime(2025, 11, 20)),
        ):
            db.add(Transaction(
                id=tx_id, user_id=user_id, amount=Decimal(amount), direction="debit",
                verification_status=status, txn_type=kind, fingerprint=f"test-{tx_id}",
                txn_at=when.replace(tzinfo=timezone.utc),
            ))
        db.commit()
        request = Request({"type": "http", "state": {"auth": {"role": "user", "sub": 1}}})
        yield db, request
    engine.dispose()


def test_overview_uses_confirmed_spending_and_only_in_scope_reviews(ledger):
    db, request = ledger
    data = main.overview(request, date(2025, 12, 1), date(2099, 12, 31), db=db)
    assert data["spent"] == 100
    assert data["categories"] == [{"name": "Uncategorized", "amount": 100}]
    assert data["pending_transactions"] == 1
    assert data["balance"] is None
    assert [item["id"] for item in data["reviews"]] == [2]


@pytest.mark.parametrize(("choice", "spent"), [("expense", 350), ("transfer", 100), ("unsure", 100)])
def test_ask_ledger_clarification_changes_only_answer(ledger, monkeypatch, choice, spent):
    db, request = ledger
    calls = []

    async def fake_model(db, provider_id, question, context):
        calls.append(context)
        return "Analysis"

    monkeypatch.setattr(main, "ask_model", fake_model)
    body = AIQuestion(
        question="Why did my spending increase?",
        from_date=date(2025, 12, 1), to_date=date(2025, 12, 11), overview=True,
    )

    first = asyncio.run(main.ai_ask(body, request, db))
    assert first["clarification"] == {"transaction_id": 2, "amount": 250, "date": "2025-12-10"}
    assert calls == []
    assert db.scalar(select(func.count()).select_from(AIConversation)) == 0

    body.clarification = LedgerClarification(transaction_id=2, choice=choice)
    answer = asyncio.run(main.ai_ask(body, request, db))
    assert answer["answer"] == "Analysis"
    assert calls[0]["period_spending"] == spent
    assert calls[0]["overview"]["comparison"]["current_spent"] == spent
    assert calls[0]["overview"]["comparison"]["previous_spent"] == 80
    assert db.get(Transaction, 2).verification_status == "pending"
    assert main.overview(request, body.from_date, body.to_date, db=db)["spent"] == 100


def test_ask_ledger_rejects_out_of_scope_clarification(ledger):
    db, request = ledger
    body = AIQuestion(
        question="Review my spending", from_date=date(2025, 12, 1), to_date=date(2025, 12, 11),
        overview=True, clarification=LedgerClarification(transaction_id=4, choice="expense"),
    )
    with pytest.raises(HTTPException) as exc:
        asyncio.run(main.ai_ask(body, request, db))
    assert exc.value.status_code == 409



def test_month_end_balance_carries_forward_without_counting_as_income(ledger):
    db, request = ledger
    # Nov 30 at the end of the day in India, before the December ledger entries.
    db.add(BalanceSnapshot(
        user_id=1, bank_balance=Decimal("1000"), cash_balance=Decimal("200"),
        as_of=datetime(2025, 11, 30, 18, 29, 59, 999999, tzinfo=timezone.utc),
        source="month_end",
    ))
    db.commit()
    start, end = date(2025, 12, 1), date(2025, 12, 11)
    through = datetime(2025, 12, 11, 18, tzinfo=timezone.utc)
    data = main.overview(request, start, end, db=db)
    report = main.summary(request, start, end, db=db)

    assert data["opening_balance"] == report["opening_balance"] == 1200
    assert report["cashflow"][-1]["opening_balance"] == 1200
    assert report["new_income"] == 0
    assert main._current_available_balance(db, 1, through)["total"] == Decimal("650")

    # A later manual balance takes effect for current cash and leaves December's opening intact.
    db.add(AvailableBalance(
        user_id=1, bank_balance=Decimal("700"), cash_balance=Decimal("50"),
        as_of=datetime(2025, 12, 11, 12, tzinfo=timezone.utc),
    ))
    db.commit()
    assert main._current_available_balance(db, 1, through)["total"] == Decimal("750")
    assert main.overview(request, start, end, db=db)["opening_balance"] == 1200
