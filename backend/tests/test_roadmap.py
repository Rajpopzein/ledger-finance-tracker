from datetime import date
from decimal import Decimal
from types import SimpleNamespace

from backend.app.services.roadmap import monthly_projection


def debt(id, lender, balance, apr, minimum):
    return SimpleNamespace(
        id=id, lender=lender, outstanding_balance=Decimal(balance),
        interest_rate=Decimal(apr), emi_amount=Decimal(minimum),
    )


def test_roadmap_strategy_changes_extra_payment_order():
    debts = [debt(1, "Smaller loan", 500, 2, 50), debt(2, "Higher APR card", 3000, 24, 100)]
    avalanche = monthly_projection(date(2027, 1, 1), Decimal("550"), debts, "avalanche", 25)
    snowball = monthly_projection(date(2027, 1, 1), Decimal("550"), debts, "snowball", 25)
    assert avalanche[0]["targets"][0]["lender"] == "Higher APR card"
    assert snowball[0]["targets"][0]["lender"] == "Smaller loan"
    assert avalanche[0]["minimums"] == 150
    assert avalanche[0]["extra_debt"] == 300
    assert avalanche[0]["savings"] == 100
    assert avalanche[-1]["month"] == "2027-06-01"


def test_roadmap_rolls_payoff_remainder_into_savings():
    steps = monthly_projection(date(2026, 12, 1), Decimal("500"), [debt(1, "Loan", 200, 0, 50)], "avalanche", 25)
    assert steps[0]["remaining_debt"] == 0
    assert steps[0]["savings"] == 300
    assert steps[1]["month"] == "2027-01-01"
    assert steps[1]["savings"] == 500


def test_roadmap_stops_when_minimum_payments_exceed_capacity():
    steps = monthly_projection(date(2027, 1, 1), Decimal("100"), [debt(1, "Loan", 2000, 10, 300)], "snowball", 25)
    assert steps == [{"month": "2027-01-01", "minimums": 300, "shortfall": 200}]
