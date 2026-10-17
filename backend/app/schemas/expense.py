from __future__ import annotations

import datetime as dt
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models.enums import PaymentMethod
from app.schemas.common import ORMModel, PositiveMoney


class ExpenseCategoryBase(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    description: str | None = None
    is_active: bool = True


class ExpenseCategoryCreate(ExpenseCategoryBase):
    pass


class ExpenseCategoryOut(ORMModel):
    id: int
    name: str
    description: str | None
    is_active: bool


class ExpenseBase(BaseModel):
    category_id: int
    expense_date: dt.date
    amount: PositiveMoney
    description: str = Field(min_length=2, max_length=255)
    vendor: str | None = Field(default=None, max_length=150)
    notes: str | None = None
    payment_method: PaymentMethod = PaymentMethod.CASH


class ExpenseCreate(ExpenseBase):
    pass


class ExpenseUpdate(BaseModel):
    category_id: int | None = None
    expense_date: dt.date | None = None
    amount: PositiveMoney | None = None
    description: str | None = Field(default=None, min_length=2, max_length=255)
    vendor: str | None = Field(default=None, max_length=150)
    notes: str | None = None
    payment_method: PaymentMethod | None = None


class ExpenseOut(ORMModel):
    id: int
    category_id: int
    category_name: str | None = None
    expense_date: dt.date
    amount: Decimal
    description: str
    vendor: str | None
    notes: str | None
    payment_method: PaymentMethod
    attachment_path: str | None
    attachment_name: str | None
    is_reversed: bool
    reversal_reason: str | None
    created_at: dt.datetime
