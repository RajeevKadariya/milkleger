from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import (
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.db.types import Money, Quantity
from app.models.enums import MovementType, enum_column


class InventoryMovement(Base):
    """Append-only stock ledger.

    Rows are never updated or deleted.  Corrections are posted as new rows of
    type ``reversal`` (or ``adjustment``) so the full history stays auditable.
    ``quantity`` is signed: positive = stock in, negative = stock out.
    """

    __tablename__ = "inventory_movements"

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    movement_type: Mapped[MovementType] = mapped_column(
        enum_column(MovementType, "movement_type"), nullable=False, index=True
    )
    quantity: Mapped[Decimal] = mapped_column(Quantity, nullable=False)
    unit_cost: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    value: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    balance_after: Mapped[Decimal] = mapped_column(Quantity, nullable=False)
    occurred_on: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    reference_type: Mapped[str | None] = mapped_column(String(40), index=True)
    reference_id: Mapped[int | None] = mapped_column(index=True)
    notes: Mapped[str | None] = mapped_column(Text)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    product: Mapped[Product] = relationship(lazy="joined")  # noqa: F821

    __table_args__ = (
        Index("ix_inventory_movements_product_occurred", "product_id", "occurred_on"),
    )
