from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .accounting_core import INDIA_TZ, _month_bounds
from .db import get_db
from .models import Debt, DebtPayment, RoadmapGoal, RoadmapMonth, RoadmapSaving, RoadmapSavingsLink, Transaction, User
from .users import current_user_id

router = APIRouter(prefix="/api/roadmap")
ZERO = Decimal("0")


class GoalInput(BaseModel):
    kind: Literal["savings", "debt"]
    title: str = Field(min_length=1, max_length=100)
    reason: str = Field(min_length=1, max_length=500)
    target: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    due_date: date
    priority: int = Field(ge=1, le=20)
    debt_id: int | None = None


class GoalTargetInput(BaseModel):
    target: Decimal = Field(gt=0, max_digits=14, decimal_places=2)


class SavingsInput(BaseModel):
    goal_id: int
    amount: Decimal = Field(ge=0, max_digits=14, decimal_places=2)


class SavingsLinkInput(BaseModel):
    goal_id: int | None = None
    transaction_id: int


def lock_owner(db, user_id):
    db.scalar(select(User.id).where(User.id == user_id).with_for_update())


def local_date(value):
    return value.replace(tzinfo=value.tzinfo or timezone.utc).astimezone(INDIA_TZ).date()


def current_date():
    return datetime.now(INDIA_TZ).date()


def active_savings_transactions(user_id):
    return select(Transaction).where(
        Transaction.user_id == user_id,
        Transaction.direction == "debit",
        Transaction.txn_type == "internal_transfer",
        Transaction.verification_status.in_(("manual", "verified")),
        Transaction.amount > 0,
    )


def progress(db, user_id, today):
    goals = db.scalars(select(RoadmapGoal).where(RoadmapGoal.user_id == user_id).order_by(RoadmapGoal.priority, RoadmapGoal.id)).all()
    payments = db.scalars(select(DebtPayment).where(DebtPayment.user_id == user_id)).all()
    payments = [payment for payment in payments if local_date(payment.paid_at) <= today]
    saved = db.execute(
        select(RoadmapSaving.goal_id, RoadmapSaving.month, RoadmapSaving.amount)
        .join(RoadmapGoal).where(RoadmapGoal.user_id == user_id)
    ).all()
    linked = db.execute(
        select(RoadmapSavingsLink.goal_id, Transaction.txn_at, Transaction.amount)
        .join(Transaction).join(RoadmapGoal)
        .where(RoadmapGoal.user_id == user_id, Transaction.user_id == user_id,
               Transaction.direction == "debit", Transaction.txn_type == "internal_transfer",
               Transaction.verification_status.in_(("manual", "verified")))
    ).all()
    saved = list(saved) + [(goal_id, local_date(at).replace(day=1), amount)
                           for goal_id, at, amount in linked if local_date(at) <= today]
    result = []
    for goal in goals:
        if goal.kind == "savings":
            actual = sum((amount for goal_id, month, amount in saved if goal_id == goal.id and month >= goal.starts_on), ZERO)
        else:
            actual = sum((p.amount for p in payments if p.debt_id == goal.debt_id and local_date(p.paid_at) >= goal.starts_on), ZERO)
        result.append({
            "id": goal.id, "title": goal.title, "reason": goal.reason, "kind": goal.kind,
            "target": float(goal.target), "actual": float(actual), "debt_id": goal.debt_id,
            "due_date": goal.due_date.isoformat(), "priority": goal.priority,
        })
    return result, payments, saved


def tracked_months(db, user_id, today, payments, savings):
    rows = db.scalars(select(RoadmapMonth).where(RoadmapMonth.user_id == user_id).order_by(RoadmapMonth.month)).all()
    result = []
    for row in rows:
        debt_target = row.minimums + row.extra_debt
        paid = sum((p.amount for p in payments if local_date(p.paid_at).replace(day=1) == row.month), ZERO)
        saved = sum((amount for _, month, amount in savings if month == row.month), ZERO)
        shortfalls = max(ZERO, debt_target - paid), max(ZERO, row.savings - saved)
        if row.month > today.replace(day=1):
            status = "Upcoming"
        elif row.month == today.replace(day=1):
            status = "In progress"
        elif row.checked_at is None:
            status = "Check-in due"
        else:
            status = "Shortfall" if any(shortfalls) else "Complete"
        result.append({
            "month": row.month.isoformat(), "status": status, "debt_target": float(debt_target),
            "savings_target": float(row.savings), "debt_paid": float(paid), "saved": float(saved),
            "debt_shortfall": float(shortfalls[0]), "savings_shortfall": float(shortfalls[1]),
        })
    return result


def owned_goal(db, user_id, goal_id):
    goal = db.get(RoadmapGoal, goal_id)
    if goal is None or goal.user_id != user_id:
        raise HTTPException(404, "Goal not found.")
    return goal


@router.post("/goals")
def create_goal(body: GoalInput, request: Request, db: Session = Depends(get_db)):
    user_id = current_user_id(request)
    lock_owner(db, user_id)
    today = current_date()
    if body.due_date < today or not body.title.strip() or not body.reason.strip():
        raise HTTPException(400, "Enter a goal, a reason, and a target date from today onward.")
    debt = db.get(Debt, body.debt_id) if body.debt_id is not None else None
    if body.kind == "debt" and (debt is None or debt.user_id != user_id):
        raise HTTPException(400, "Select a debt from your ledger.")
    if body.kind == "debt" and db.scalar(select(RoadmapGoal.id).where(
        RoadmapGoal.user_id == user_id, RoadmapGoal.debt_id == debt.id
    ).limit(1)) is not None:
        raise HTTPException(409, "A goal already tracks payments for this debt.")
    values = body.model_dump(exclude={"debt_id"})
    db.add(RoadmapGoal(user_id=user_id, starts_on=today.replace(day=1), debt_id=debt.id if body.kind == "debt" else None, **values))
    db.commit()
    return {"saved": True}


@router.patch("/goals/{goal_id}")
def update_goal_target(goal_id: int, body: GoalTargetInput, request: Request, db: Session = Depends(get_db)):
    user_id = current_user_id(request)
    lock_owner(db, user_id)
    goal = owned_goal(db, user_id, goal_id)
    goal.target = body.target
    db.commit()
    return {"saved": True}


def owned_month(db, user_id, month):
    row = db.get(RoadmapMonth, (user_id, month))
    if row is None:
        raise HTTPException(404, "Saved roadmap month not found.")
    if month > current_date().replace(day=1):
        raise HTTPException(400, "This roadmap month has not started.")
    return row


@router.get("/months/{month}/savings")
def savings_options(month: date, request: Request, db: Session = Depends(get_db)):
    user_id = current_user_id(request)
    owned_month(db, user_id, month)
    _, _, start, end = _month_bounds(month.strftime("%Y-%m"))
    rows = db.execute(
        active_savings_transactions(user_id).add_columns(RoadmapSavingsLink.goal_id)
        .outerjoin(RoadmapSavingsLink, RoadmapSavingsLink.transaction_id == Transaction.id)
        .where(Transaction.txn_at >= start, Transaction.txn_at < end, Transaction.txn_at <= datetime.now(timezone.utc))
        .order_by(Transaction.txn_at.desc(), Transaction.id.desc())
    ).all()
    manual = db.execute(select(RoadmapSaving.goal_id, RoadmapSaving.amount).join(RoadmapGoal)
                        .where(RoadmapGoal.user_id == user_id, RoadmapSaving.month == month)).all()
    return {
        "transfers": [{"id": tx.id, "goal_id": goal_id, "amount": float(tx.amount),
                       "date": local_date(tx.txn_at).isoformat(), "label": tx.merchant or tx.description_raw or "Transfer"}
                      for tx, goal_id in rows],
        "manual": [{"goal_id": goal_id, "amount": float(amount)} for goal_id, amount in manual],
    }


@router.put("/months/{month}/savings")
def record_savings(month: date, body: SavingsInput, request: Request, db: Session = Depends(get_db)):
    user_id = current_user_id(request)
    lock_owner(db, user_id)
    checkpoint = owned_month(db, user_id, month)
    goal = owned_goal(db, user_id, body.goal_id)
    if goal.kind != "savings" or month < goal.starts_on:
        raise HTTPException(400, "Select a savings goal active in this month.")
    row = db.get(RoadmapSaving, (goal.id, month))
    if row:
        row.amount = body.amount
    else:
        db.add(RoadmapSaving(goal_id=goal.id, month=month, amount=body.amount))
    checkpoint.checked_at = None
    db.commit()
    return {"saved": True}


@router.put("/months/{month}/savings-transfer")
def link_savings(month: date, body: SavingsLinkInput, request: Request, db: Session = Depends(get_db)):
    user_id = current_user_id(request)
    lock_owner(db, user_id)
    checkpoint = owned_month(db, user_id, month)
    tx = db.get(Transaction, body.transaction_id)
    if tx is None or tx.user_id != user_id or local_date(tx.txn_at).replace(day=1) != month:
        raise HTTPException(400, "Select a transfer from this month.")
    row = db.get(RoadmapSavingsLink, tx.id)
    if body.goal_id is None:
        if row:
            owned_goal(db, user_id, row.goal_id)
            db.delete(row)
    else:
        goal = owned_goal(db, user_id, body.goal_id)
        eligible = db.scalar(active_savings_transactions(user_id).where(Transaction.id == tx.id))
        if goal.kind != "savings" or month < goal.starts_on or eligible is None or local_date(tx.txn_at) > current_date():
            raise HTTPException(400, "Select a confirmed outgoing transfer from this month and an active savings goal.")
        if row:
            owned_goal(db, user_id, row.goal_id)
            row.goal_id = goal.id
        else:
            db.add(RoadmapSavingsLink(transaction_id=tx.id, goal_id=goal.id))
    checkpoint.checked_at = None
    db.commit()
    return {"saved": True}


@router.post("/months/{month}/check-in")
def check_in(month: date, request: Request, db: Session = Depends(get_db)):
    user_id = current_user_id(request)
    lock_owner(db, user_id)
    row = owned_month(db, user_id, month)
    if month >= current_date().replace(day=1):
        raise HTTPException(400, "Check-in opens when the month ends.")
    row.checked_at = datetime.now(timezone.utc)
    db.commit()
    return {"saved": True}
