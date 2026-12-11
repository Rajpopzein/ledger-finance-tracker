from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP

ZERO = Decimal("0")
CENT = Decimal("0.01")


def month_after(month: date, offset: int) -> date:
    year, index = divmod(month.year * 12 + month.month - 1 + offset, 12)
    return date(year, index + 1, 1)


def monthly_projection(start, capacity, debts, strategy, savings_percent):
    balances = {debt.id: debt.outstanding_balance for debt in debts}
    steps = []
    for offset in range(6):
        interest = {
            debt.id: (balances[debt.id] * debt.interest_rate / 1200).quantize(CENT, ROUND_HALF_UP)
            for debt in debts
        }
        for debt in debts:
            balances[debt.id] += interest[debt.id]
        minimums = {debt.id: min(debt.emi_amount, balances[debt.id]) for debt in debts}
        required = sum(minimums.values(), ZERO)
        if required > capacity:
            steps.append({
                "month": month_after(start, offset).isoformat(),
                "shortfall": float(required - capacity),
                "minimums": float(required),
            })
            break

        remaining = capacity - required
        for debt in debts:
            balances[debt.id] -= minimums[debt.id]
        savings = (remaining * savings_percent / 100).quantize(CENT, ROUND_HALF_UP)
        extra = remaining - savings
        targets = []
        payments = dict(minimums)
        active = [debt for debt in debts if balances[debt.id] > ZERO]
        if strategy == "avalanche":
            active.sort(key=lambda debt: (-debt.interest_rate, balances[debt.id], debt.id))
        else:
            active.sort(key=lambda debt: (balances[debt.id], -debt.interest_rate, debt.id))
        for debt in active:
            payment = min(balances[debt.id], extra)
            if payment > ZERO:
                balances[debt.id] -= payment
                payments[debt.id] += payment
                extra -= payment
                targets.append({"lender": debt.lender, "amount": float(payment), "cleared": balances[debt.id] == ZERO})
        steps.append({
            "month": month_after(start, offset).isoformat(),
            "minimums": float(required),
            "extra_debt": float(remaining - savings - extra),
            "savings": float(savings + extra),
            "remaining_debt": float(sum(balances.values(), ZERO)),
            "targets": targets,
            "debt_payments": {debt_id: float(payment) for debt_id, payment in payments.items()},
        })
    return steps

def allocate_goals(goals, steps):
    remaining = {goal["id"]: max(ZERO, Decimal(str(goal["target"])) - Decimal(str(goal["actual"]))) for goal in goals}
    for goal in goals:
        goal["projected_by_deadline"] = 0
    for step in steps:
        if "shortfall" in step:
            break
        available = Decimal(str(step["savings"]))
        debt_payments = {key: Decimal(str(value)) for key, value in step["debt_payments"].items()}
        step["goals"] = []
        for goal in goals:
            goal_id = goal["id"]
            if goal["kind"] == "savings":
                allocation = min(available, remaining[goal_id])
                available -= allocation
            else:
                debt_id = goal["debt_id"]
                budget = debt_payments.get(debt_id, ZERO)
                allocation = min(budget, remaining[goal_id])
                debt_payments[debt_id] = budget - allocation
            if allocation:
                remaining[goal_id] -= allocation
                step["goals"].append({"id":goal_id,"title":goal["title"],"amount":float(allocation)})
                if month_after(date.fromisoformat(step["month"]),1) - timedelta(days=1) <= date.fromisoformat(goal["due_date"]):
                    goal["projected_by_deadline"] = round(goal["projected_by_deadline"] + float(allocation),2)
