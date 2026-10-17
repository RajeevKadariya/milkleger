from __future__ import annotations

import datetime as dt
from decimal import Decimal

from pydantic import BaseModel, Field

from app.models.enums import MovementType, ProductCategory, Unit
from app.schemas.common import MoneyDecimal, ORMModel, QuantityDecimal


class ProductBase(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    category: ProductCategory = ProductCategory.OTHER
    unit: Unit = Unit.LITER
    unit_price: MoneyDecimal = Decimal("0")
    cost_price: MoneyDecimal = Decimal("0")
    is_raw_material: bool = False
    is_sellable: bool = True
    reorder_level: QuantityDecimal = Decimal("0")
    description: str | None = None
    is_active: bool = True


class ProductCreate(ProductBase):
    sku: str | None = Field(default=None, max_length=32)
    opening_stock: QuantityDecimal = Decimal("0")


class ProductUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    category: ProductCategory | None = None
    unit: Unit | None = None
    unit_price: MoneyDecimal | None = None
    cost_price: MoneyDecimal | None = None
    is_raw_material: bool | None = None
    is_sellable: bool | None = None
    reorder_level: QuantityDecimal | None = None
    description: str | None = None
    is_active: bool | None = None


class ProductOut(ORMModel):
    id: int
    sku: str
    name: str
    category: ProductCategory
    unit: Unit
    unit_price: Decimal
    cost_price: Decimal
    is_raw_material: bool
    is_sellable: bool
    reorder_level: Decimal
    description: str | None
    is_active: bool
    quantity_on_hand: Decimal = Decimal("0")
    average_cost: Decimal = Decimal("0")
    stock_value: Decimal = Decimal("0")
    is_low_stock: bool = False
    created_at: dt.datetime


class StockAdjustment(BaseModel):
    """Manual stock correction (count variance, spoilage, donation...)."""

    quantity_delta: Decimal = Field(description="Signed change; use negative to reduce stock")
    movement_type: MovementType = MovementType.ADJUSTMENT
    unit_cost: MoneyDecimal | None = None
    occurred_on: dt.date | None = None
    reason: str = Field(min_length=3, max_length=255)


class MovementOut(ORMModel):
    id: int
    product_id: int
    product_name: str | None = None
    movement_type: MovementType
    quantity: Decimal
    unit_cost: Decimal
    value: Decimal
    balance_after: Decimal
    occurred_on: dt.date
    reference_type: str | None
    reference_id: int | None
    notes: str | None
    created_at: dt.datetime


class InventoryRow(BaseModel):
    product_id: int
    sku: str
    name: str
    category: ProductCategory
    unit: Unit
    quantity_on_hand: Decimal
    average_cost: Decimal
    stock_value: Decimal
    reorder_level: Decimal
    is_low_stock: bool
    unit_price: Decimal
