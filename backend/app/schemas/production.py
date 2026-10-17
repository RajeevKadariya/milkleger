from __future__ import annotations

import datetime as dt
from decimal import Decimal

from pydantic import BaseModel, Field, model_validator

from app.models.enums import BatchStatus
from app.schemas.common import MoneyDecimal, ORMModel, PositiveQuantity


class BatchInputCreate(BaseModel):
    product_id: int
    quantity: PositiveQuantity
    unit_cost: MoneyDecimal | None = None


class BatchInputOut(ORMModel):
    id: int
    product_id: int
    product_name: str | None = None
    quantity: Decimal
    unit_cost: Decimal
    line_cost: Decimal


class ProductionBatchCreate(BaseModel):
    production_date: dt.date
    output_product_id: int
    output_quantity: PositiveQuantity
    waste_quantity: Decimal = Field(default=Decimal("0"), ge=0, max_digits=14, decimal_places=3)
    overhead_cost: MoneyDecimal = Decimal("0")
    notes: str | None = Field(default=None, max_length=500)
    inputs: list[BatchInputCreate] = Field(min_length=1)

    @model_validator(mode="after")
    def _unique_inputs(self) -> ProductionBatchCreate:
        ids = [i.product_id for i in self.inputs]
        if len(ids) != len(set(ids)):
            raise ValueError("each input product may appear only once")
        if any(i.product_id == self.output_product_id for i in self.inputs):
            raise ValueError("output product cannot also be an input")
        return self


class ProductionBatchOut(ORMModel):
    id: int
    batch_code: str
    production_date: dt.date
    output_product_id: int
    output_product_name: str | None = None
    output_quantity: Decimal
    waste_quantity: Decimal
    input_cost_total: Decimal
    overhead_cost: Decimal
    output_unit_cost: Decimal
    total_cost: Decimal
    yield_percent: Decimal
    status: BatchStatus
    notes: str | None
    reversal_reason: str | None
    created_at: dt.datetime
    inputs: list[BatchInputOut] = []
