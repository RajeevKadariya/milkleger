from __future__ import annotations

import datetime as dt
from decimal import Decimal

from pydantic import BaseModel, EmailStr, Field

from app.db.types import money
from app.models.enums import PaymentMethod
from app.schemas.common import MoneyDecimal, ORMModel


# --------------------------------------------------------------------------- #
# Farmers
# --------------------------------------------------------------------------- #
class FarmerBase(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    phone: str | None = Field(default=None, max_length=32)
    email: EmailStr | None = None
    village: str | None = Field(default=None, max_length=120)
    address: str | None = None
    default_rate_per_liter: MoneyDecimal = Decimal("0")
    opening_balance: MoneyDecimal = Decimal("0")
    notes: str | None = None
    is_active: bool = True


class FarmerCreate(FarmerBase):
    code: str | None = Field(default=None, max_length=32)


class FarmerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    phone: str | None = Field(default=None, max_length=32)
    email: EmailStr | None = None
    village: str | None = Field(default=None, max_length=120)
    address: str | None = None
    default_rate_per_liter: MoneyDecimal | None = None
    opening_balance: MoneyDecimal | None = None
    notes: str | None = None
    is_active: bool | None = None


class FarmerOut(ORMModel):
    id: int
    code: str
    name: str
    phone: str | None
    email: str | None
    village: str | None
    address: str | None
    default_rate_per_liter: Decimal
    opening_balance: Decimal
    notes: str | None
    is_active: bool
    created_at: dt.datetime


class FarmerBalance(ORMModel):
    farmer_id: int
    total_liters: Decimal
    total_amount: Decimal
    total_paid: Decimal
    balance_payable: Decimal


class FarmerPaymentBase(BaseModel):
    farmer_id: int
    amount: MoneyDecimal
    payment_date: dt.date
    method: PaymentMethod = PaymentMethod.CASH
    reference: str | None = Field(default=None, max_length=120)
    notes: str | None = None


class FarmerPaymentCreate(FarmerPaymentBase):
    pass


class FarmerPaymentOut(ORMModel):
    id: int
    farmer_id: int
    amount: Decimal
    payment_date: dt.date
    method: PaymentMethod
    reference: str | None
    notes: str | None
    created_at: dt.datetime
    farmer_name: str | None = None


# --------------------------------------------------------------------------- #
# Customers
# --------------------------------------------------------------------------- #
class CustomerBase(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    phone: str | None = Field(default=None, max_length=32)
    email: EmailStr | None = None
    address: str | None = None
    credit_limit: MoneyDecimal = Decimal("0")
    opening_balance: MoneyDecimal = Decimal("0")
    is_walk_in: bool = False
    notes: str | None = None
    is_active: bool = True


class CustomerCreate(CustomerBase):
    code: str | None = Field(default=None, max_length=32)


class CustomerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    phone: str | None = Field(default=None, max_length=32)
    email: EmailStr | None = None
    address: str | None = None
    credit_limit: MoneyDecimal | None = None
    opening_balance: MoneyDecimal | None = None
    is_walk_in: bool | None = None
    notes: str | None = None
    is_active: bool | None = None


class CustomerOut(ORMModel):
    id: int
    code: str
    name: str
    phone: str | None
    email: str | None
    address: str | None
    credit_limit: Decimal
    opening_balance: Decimal
    is_walk_in: bool
    notes: str | None
    is_active: bool
    created_at: dt.datetime


class CustomerBalance(ORMModel):
    customer_id: int
    opening_balance: Decimal
    total_invoiced: Decimal
    total_paid: Decimal
    balance_due: Decimal
    credit_limit: Decimal
    credit_available: Decimal
    is_over_limit: bool


class CustomerStatementLine(BaseModel):
    date: dt.date
    kind: str
    reference: str
    debit: Decimal
    credit: Decimal
    balance: Decimal


class CustomerStatement(BaseModel):
    customer: CustomerOut
    opening_balance: Decimal
    closing_balance: Decimal
    lines: list[CustomerStatementLine]
    totals: CustomerBalance


def quantize_money(value: Decimal) -> Decimal:
    return money(value)
