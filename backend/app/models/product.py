from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.db.types import Money, Quantity
from app.models.enums import ProductCategory, Unit, enum_column


class Product(Base, TimestampMixin):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(primary_key=True)
    sku: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    category: Mapped[ProductCategory] = mapped_column(
        enum_column(ProductCategory, "product_category"),
        default=ProductCategory.OTHER,
        nullable=False,
        index=True,
    )
    unit: Mapped[Unit] = mapped_column(
        enum_column(Unit, "unit"), default=Unit.LITER, nullable=False
    )
    unit_price: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    cost_price: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    is_raw_material: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_sellable: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    reorder_level: Mapped[Decimal] = mapped_column(Quantity, default=Decimal("0.000"))
    description: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    inventory: Mapped[InventoryItem] = relationship(
        back_populates="product", uselist=False, lazy="joined"
    )

    __table_args__ = (
        CheckConstraint("unit_price >= 0", name="unit_price_non_negative"),
        CheckConstraint("cost_price >= 0", name="cost_price_non_negative"),
    )


class InventoryItem(Base, TimestampMixin):
    """Current on-hand position for one product.

    ``quantity_on_hand`` is the single source of truth for stock.  It is only
    ever changed through :mod:`app.services.inventory` so that every change is
    paired with a movement row and is safe under concurrency.
    """

    __tablename__ = "inventory_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    quantity_on_hand: Mapped[Decimal] = mapped_column(
        Quantity, default=Decimal("0.000"), nullable=False
    )
    average_cost: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    last_movement_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))

    product: Mapped[Product] = relationship(back_populates="inventory", lazy="joined")

    __table_args__ = (
        CheckConstraint("quantity_on_hand >= 0", name="quantity_on_hand_non_negative"),
        UniqueConstraint("product_id", name="uq_inventory_items_product_id"),
    )

    @property
    def stock_value(self) -> Decimal:
        return (self.quantity_on_hand * self.average_cost).quantize(Decimal("0.01"))
