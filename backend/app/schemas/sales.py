from __future__ import annotations

import datetime as dt
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator

from app.models.enums import DocumentStatus, PaymentMethod, SaleType
from app.schemas.common import MoneyDecimal, ORMModel, PositiveQuantity


class SaleItemCreate(BaseModel):
    product_id: int
    quantity: PositiveQuantity
    unit_price: MoneyDecimal | None = None  # defaults to product unit_price


class SaleItemOut(ORMModel):
    id: int
    product_id: int
    product_name: str | None = None
    product_unit: str | None = None
    quantity: Decimal
    unit_price: Decimal
    line_total: Decimal
    unit_cost: Decimal
    line_cost: Decimal


class SaleCreate(BaseModel):
    customer_id: int
    sale_date: dt.date
    sale_type: SaleType = SaleType.CASH
    discount: MoneyDecimal = Decimal("0")
    amount_paid: MoneyDecimal = Decimal("0")
    payment_method: PaymentMethod = PaymentMethod.CASH
    notes: str | None = Field(default=None, max_length=500)
    items: list[SaleItemCreate] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique_products(self) -> SaleCreate:
        ids = [i.product_id for i in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("merge duplicate products into a single line")
        return self


class SaleOut(ORMModel):
    id: int
    invoice_number: str
    customer_id: int
    customer_name: str | None = None
    sale_date: dt.date
    sale_type: SaleType
    status: DocumentStatus
    subtotal: Decimal
    discount: Decimal
    total: Decimal
    amount_paid: Decimal
    balance_due: Decimal
    cost_of_goods: Decimal
    gross_profit: Decimal = Decimal("0")
    notes: str | None
    reversal_reason: str | None
    created_at: dt.datetime
    items: list[SaleItemOut] = []


class PaymentCreate(BaseModel):
    customer_id: int
    sale_id: int | None = None
    amount: MoneyDecimal
    payment_date: dt.date
    method: PaymentMethod = PaymentMethod.CASH
    reference: str | None = Field(default=None, max_length=120)
    notes: str | None = Field(default=None, max_length=500)


class PaymentOut(ORMModel):
    id: int
    receipt_number: str
    customer_id: int
    customer_name: str | None = None
    sale_id: int | None
    invoice_number: str | None = None
    amount: Decimal
    payment_date: dt.date
    method: PaymentMethod
    reference: str | None
    notes: str | None
    is_reversed: bool
    reversal_reason: str | None
    created_at: dt.datetime


class ReversalRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)
