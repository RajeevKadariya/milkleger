"""Schemas for recurring customer deliveries and the daily register."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator

from app.models.enums import Shift, Unit
from app.schemas.common import PositiveQuantity, QuantityDecimal


# --------------------------------------------------------------------------- #
# Saved delivery profiles
# --------------------------------------------------------------------------- #
class DeliveryProfileCreate(BaseModel):
    customer_id: int
    shift: Shift
    product_id: int
    default_quantity: PositiveQuantity
    notes: str | None = Field(default=None, max_length=500)


class DeliveryProfileUpdate(BaseModel):
    shift: Shift | None = None
    product_id: int | None = None
    default_quantity: PositiveQuantity | None = None
    is_active: bool | None = None
    notes: str | None = Field(default=None, max_length=500)


class DeliveryProfileOut(BaseModel):
    id: int
    customer_id: int
    customer_name: str
    customer_code: str
    shift: Shift
    product_id: int
    product_name: str
    product_unit: Unit
    unit_price: Decimal
    default_quantity: Decimal
    is_active: bool
    notes: str | None
    created_at: dt.datetime
    updated_at: dt.datetime


# --------------------------------------------------------------------------- #
# Register input
# --------------------------------------------------------------------------- #
class DeliveryItemInput(BaseModel):
    """One delivered line.

    A standing product sends ``profile_id`` (and may still send ``customer_id``
    for older clients). A one-off extra sends ``product_id`` with no profile.
    When both are omitted, the server resolves the customer's single active
    profile for the shift (kept for backwards compatibility).
    """

    customer_id: int
    profile_id: int | None = None
    product_id: int | None = None
    quantity: QuantityDecimal = Decimal("0.000")
    is_skipped: bool = False
    notes: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def _validate_quantity(self) -> DeliveryItemInput:
        if self.is_skipped:
            # A skipped delivery never contributes quantity or money.
            self.quantity = Decimal("0.000")
        elif self.quantity <= 0:
            raise ValueError("quantity must be greater than 0 unless the delivery is skipped")
        return self


class DeliveryConfirmIn(BaseModel):
    delivery_date: dt.date
    shift: Shift
    notes: str | None = Field(default=None, max_length=1000)
    items: list[DeliveryItemInput] = Field(min_length=1)


class DeliveryCorrectionIn(BaseModel):
    """Admin correction. A reason is mandatory so the audit trail is useful."""

    reason: str = Field(min_length=3, max_length=500)
    delivery_date: dt.date | None = None
    shift: Shift | None = None
    notes: str | None = Field(default=None, max_length=1000)
    items: list[DeliveryItemInput] | None = Field(default=None, min_length=1)


# --------------------------------------------------------------------------- #
# Register output
# --------------------------------------------------------------------------- #
class DeliveryItemOut(BaseModel):
    id: int
    customer_id: int
    customer_name: str
    customer_code: str
    profile_id: int | None
    product_id: int | None
    product_name: str | None
    product_unit: Unit | None
    usual_quantity: Decimal
    quantity: Decimal
    unit_price: Decimal
    amount: Decimal
    is_skipped: bool
    notes: str | None


class DeliveryUnitTotal(BaseModel):
    """Quantity rolled up per unit, because litres + kilograms is not a number."""

    unit: Unit
    quantity: Decimal


class DeliveryRegisterOut(BaseModel):
    id: int
    register_date: dt.date
    shift: Shift
    total_quantity: Decimal
    total_amount: Decimal
    item_count: int
    customer_count: int
    totals_by_unit: list[DeliveryUnitTotal]
    notes: str | None
    confirmed_at: dt.datetime | None
    confirmed_by_name: str | None
    correction_count: int
    last_corrected_at: dt.datetime | None
    last_corrected_by_name: str | None
    last_correction_reason: str | None
    created_at: dt.datetime
    items: list[DeliveryItemOut]


class DeliveryPreviewRow(BaseModel):
    """A row before confirmation: the saved usual quantity plus today's value."""

    profile_id: int | None
    customer_id: int
    customer_name: str
    customer_code: str
    phone: str | None
    product_id: int
    product_name: str
    product_unit: Unit
    usual_quantity: Decimal
    quantity: Decimal
    unit_price: Decimal
    amount: Decimal
    is_skipped: bool
    notes: str | None


class DeliveryPreview(BaseModel):
    delivery_date: dt.date
    shift: Shift
    saved_register: DeliveryRegisterOut | None
    rows: list[DeliveryPreviewRow]


# Re-exported for endpoint signatures that mention the money type explicitly.
__all__ = [
    "DeliveryConfirmIn",
    "DeliveryCorrectionIn",
    "DeliveryItemInput",
    "DeliveryItemOut",
    "DeliveryPreview",
    "DeliveryPreviewRow",
    "DeliveryProfileCreate",
    "DeliveryProfileOut",
    "DeliveryProfileUpdate",
    "DeliveryRegisterOut",
    "DeliveryUnitTotal",
]
