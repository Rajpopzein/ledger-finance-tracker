from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
from fastapi import HTTPException, Request
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from backend.app.db import Base
from backend.app.models import Debt, DebtPayment, RoadmapMonth, Transaction, User
from backend.app.roadmap_tracking import (
    GoalInput, GoalTargetInput, SavingsInput, SavingsLinkInput, check_in, create_goal, link_savings,
    progress, record_savings, savings_options, tracked_months, update_goal_target,
)
from backend.app.services.roadmap import allocate_goals


def request(user_id):
    return Request({"type":"http","state":{"auth":{"role":"user","sub":user_id}}})


def test_check_in_uses_actual_payments_and_confirmed_savings(monkeypatch):
    monkeypatch.setattr("backend.app.roadmap_tracking.current_date", lambda: date(2025, 1, 3))
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        for user_id in (1, 2):
            db.add(User(id=user_id, email=f"u{user_id}@example.test", handle=f"u_{user_id}",
                        name="Test", password_salt="test", password_hash="test"))
        db.add(Debt(id=1, user_id=1, lender="Card", principal=500, outstanding_balance=500))
        db.commit()
        create_goal(GoalInput(kind="savings", title="Emergency fund", reason="Cover surprises",
                             target=1000, due_date=date(2025, 12, 31), priority=1), request(1), db)
        jan = date(2025, 1, 1)
        feb = date(2025, 2, 1)
        db.add_all([
            RoadmapMonth(user_id=1, month=jan, minimums=50, extra_debt=50, savings=100),
            RoadmapMonth(user_id=1, month=feb, minimums=50, extra_debt=0, savings=100),
            DebtPayment(debt_id=1, user_id=1, amount=100, paid_at=datetime(2025,1,4,tzinfo=timezone.utc)),
            Transaction(id=2,user_id=1,amount=40,direction="debit",txn_type="internal_transfer",
                        verification_status="verified",fingerprint="a",txn_at=datetime(2025,1,4,tzinfo=timezone.utc)),
            Transaction(id=3,user_id=2,amount=900,direction="debit",txn_type="internal_transfer",
                        verification_status="verified",fingerprint="b",txn_at=datetime(2025,1,4,tzinfo=timezone.utc)),
        ])
        db.commit()
        with pytest.raises(HTTPException) as exc:
            check_in(jan, request(1), db)
        assert exc.value.status_code == 400
        monkeypatch.setattr("backend.app.roadmap_tracking.current_date", lambda: date(2025, 2, 3))
        assert [tx["id"] for tx in savings_options(jan, request(1), db)["transfers"]] == [2]
        with pytest.raises(HTTPException):
            link_savings(jan,SavingsLinkInput(goal_id=1,transaction_id=3),request(1),db)
        with pytest.raises(HTTPException):
            record_savings(jan,SavingsInput(goal_id=1,amount=50),request(2),db)
        link_savings(jan,SavingsLinkInput(goal_id=1,transaction_id=2),request(1),db)
        link_savings(jan,SavingsLinkInput(goal_id=1,transaction_id=2),request(1),db)
        record_savings(jan,SavingsInput(goal_id=1,amount=50),request(1),db)
        check_in(jan,request(1),db)
        goals,payments,savings=progress(db,1,date(2025,2,3))
        checks=tracked_months(db,1,date(2025,2,3),payments,savings)
        assert goals[0]["actual"] == 90
        assert checks[0]["status"] == "Shortfall"
        assert checks[0]["savings_shortfall"] == 10
        assert checks[0]["debt_paid"] == 100
        assert checks[1]["status"] == "In progress"

        record_savings(jan,SavingsInput(goal_id=1,amount=60),request(1),db)
        check_in(jan,request(1),db)
        _,payments,savings=progress(db,1,date(2025,2,3))
        assert tracked_months(db,1,date(2025,2,3),payments,savings)[0]["status"] == "Complete"
        with pytest.raises(HTTPException) as exc:
            update_goal_target(1,GoalTargetInput(target=1500),request(2),db)
        assert exc.value.status_code == 404
        update_goal_target(1,GoalTargetInput(target=1500),request(1),db)
        goals,payments,savings=progress(db,1,date(2025,2,3))
        assert goals[0]["target"] == 1500
        assert goals[0]["actual"] == 100
        assert tracked_months(db,1,date(2025,2,3),payments,savings)[0]["savings_target"] == 100
    engine.dispose()


def test_goal_projection_allocates_once_by_priority_and_respects_deadline():
    goals=[
        {"id":1,"title":"Buffer","kind":"savings","target":100,"actual":60,"due_date":"2027-02-28"},
        {"id":2,"title":"Other","kind":"savings","target":100,"actual":0,"due_date":"2027-01-15"},
        {"id":3,"title":"Card","kind":"debt","target":100,"actual":30,"due_date":"2027-01-31","debt_id":8},
    ]
    steps=[{"month":"2027-01-01","savings":100,"debt_payments":{8:Decimal(90)}}]
    allocate_goals(goals,steps)
    assert [row["amount"] for row in steps[0]["goals"]] == [40,60,70]
    assert [goal["projected_by_deadline"] for goal in goals] == [40,0,70]


def test_saving_forecast_keeps_months_that_have_started(monkeypatch):
    from backend.app import main
    from backend.app.services.roadmap import month_after

    current = datetime.now(main.INDIA_TZ).date().replace(day=1)
    next_month = month_after(current, 1)
    engine = create_engine("sqlite+pysqlite:///:memory:")
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(User(id=1,email="save@example.test",handle="save",name="Test",
                    password_salt="test",password_hash="test"))
        db.add(RoadmapMonth(user_id=1,month=current,minimums=10,extra_debt=10,savings=20))
        db.add(RoadmapMonth(user_id=1,month=next_month,minimums=10,extra_debt=10,savings=20))
        db.commit()
        monkeypatch.setattr(main,"_roadmap_data",lambda *_: {"steps":[{
            "month":next_month.isoformat(),"minimums":40,"extra_debt":50,"savings":60,
        }]})
        main.save_roadmap(request(1),"avalanche",25,db)
        assert db.get(RoadmapMonth,(1,current)).savings == 20
        assert db.get(RoadmapMonth,(1,next_month)).savings == 60
    engine.dispose()
