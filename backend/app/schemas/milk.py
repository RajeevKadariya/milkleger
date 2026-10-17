from __future__ import annotations

import datetime as dt
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator

from app.models.enums import Shift
from app.schemas.common import MoneyDecimal, ORMModel, Percent, PositiveQuantity


class MilkCollectionBase(BaseModel):
    farmer_id: int
    collection_date: dt.date
    shift: Shift
    quantity_liters: PositiveQuantity
    fat_percent: Percent | None = None
    snf_percent: Percent | None = None
    rate_per_liter: MoneyDecimal
    notes: str | None = Field(default=None, max_length=500)


class MilkCollectionCreate(MilkCollectionBase):
    # When omitted, the farmer's default rate is used.
    rate_per_liter: MoneyDecimal | None = None

    @model_validator(mode="after")
    def _check_fat_snf(self) -> MilkCollectionCreate:
        if self.fat_percent is not None and self.fat_percent > 15:
            raise ValueError("fat_percent looks implausible (>15)")
        return self


class MilkCollectionUpdate(BaseModel):
    collection_date: dt.date | None = None
    shift: Shift | None = None
    quantity_liters: PositiveQuantity | None = None
    fat_percent: Percent | None = None
    snf_percent: Percent | None = None
    rate_per_liter: MoneyDecimal | None = None
    notes: str | None = Field(default=None, max_length=500)


class MilkCollectionOut(ORMModel):
    id: int
    farmer_id: int
    farmer_name: str | None = None
    farmer_code: str | None = None
    collection_date: dt.date
    shift: Shift
    quantity_liters: Decimal
    fat_percent: Decimal | None
    snf_percent: Decimal | None
    rate_per_liter: Decimal
    amount: Decimal
    notes: str | None
    is_reversed: bool
    reversal_reason: str | None = None
    created_at: dt.datetime


class ShiftSummary(BaseModel):
    shift: Shift
    entries: int
    liters: Decimal
    amount: Decimal


class MilkSummary(BaseModel):
    date_from: dt.date
    date_to: dt.date
    total_entries: int
    total_liters: Decimal
    total_amount: Decimal
    average_rate: Decimal
    by_shift: list[ShiftSummary]
    by_day: list[dict]
