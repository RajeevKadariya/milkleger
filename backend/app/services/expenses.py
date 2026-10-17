"""Operating expense service."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.exceptions import AlreadyReversedError, NotFoundError, ValidationError
from app.db.types import money
from app.models.expense import Expense, ExpenseCategory
from app.models.user import User
from app.services import audit


def create_expense(db: Session, *, actor: User | None, data) -> Expense:
    category = db.get(ExpenseCategory, data.category_id)
    if category is None:
        raise NotFoundError(f"expense category {data.category_id} not found")
    if not category.is_active:
        raise ValidationError(f"category '{category.name}' is inactive")

    expense = Expense(
        category_id=category.id,
        expense_date=data.expense_date,
        amount=money(data.amount),
        description=data.description,
        vendor=data.vendor,
        notes=data.notes,
        payment_method=data.payment_method,
        created_by_id=actor.id if actor else None,
    )
    db.add(expense)
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="expense.create",
        entity_type="expense",
        entity_id=expense.id,
        summary=f"{category.name}: {expense.amount} — {expense.description}",
        changes={
            "category": category.name,
            "amount": expense.amount,
            "expense_date": expense.expense_date,
            "payment_method": expense.payment_method.value,
        },
    )
    return expense


def reverse_expense(db: Session, *, actor: User | None, expense: Expense, reason: str) -> Expense:
    if expense.is_reversed:
        raise AlreadyReversedError("this expense is already reversed")
    expense.is_reversed = True
    expense.reversal_reason = reason
    audit.record(
        db,
        actor=actor,
        action="expense.reverse",
        entity_type="expense",
        entity_id=expense.id,
        summary=f"Reversed expense #{expense.id} ({expense.amount}): {reason}",
        changes={"reason": reason, "amount": expense.amount},
    )
    db.flush()
    return expense
