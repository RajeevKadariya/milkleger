from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.db.types import Money, Quantity
from app.models.enums import BatchStatus, enum_column


class ProductionBatch(Base, TimestampMixin):
    """Converts one or more input products into one output product.

    Example: 100 L raw milk (input) -> 20 kg paneer (output) + 12 L whey/waste.
    """

    __tablename__ = "production_batches"

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_code: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    production_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    output_product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    output_quantity: Mapped[Decimal] = mapped_column(Quantity, nullable=False)
    waste_quantity: Mapped[Decimal] = mapped_column(Quantity, default=Decimal("0.000"), nullable=False)
    input_cost_total: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    output_unit_cost: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    # Extra cost beyond raw material (labour, fuel, packaging...)
    overhead_cost: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    status: Mapped[BatchStatus] = mapped_column(
        enum_column(BatchStatus, "batch_status"), default=BatchStatus.DRAFT, nullable=False, index=True
    )
    notes: Mapped[str | None] = mapped_column(Text)
    reversal_reason: Mapped[str | None] = mapped_column(Text)
    completed_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    output_product: Mapped[Product] = relationship(  # noqa: F821
        foreign_keys=[output_product_id], lazy="joined"
    )
    inputs: Mapped[list[ProductionBatchInput]] = relationship(
        back_populates="batch", cascade="all, delete-orphan", lazy="selectin"
    )

    __table_args__ = (
        CheckConstraint("output_quantity >= 0", name="output_quantity_non_negative"),
        CheckConstraint("waste_quantity >= 0", name="waste_quantity_non_negative"),
        Index("ix_production_batches_date_status", "production_date", "status"),
    )

    @property
    def total_cost(self) -> Decimal:
        return (self.input_cost_total + self.overhead_cost).quantize(Decimal("0.01"))

    @property
    def yield_percent(self) -> Decimal:
        total_in = sum((i.quantity for i in self.inputs), Decimal("0"))
        if total_in <= 0:
            return Decimal("0.00")
        return ((self.output_quantity / total_in) * 100).quantize(Decimal("0.01"))


class ProductionBatchInput(Base):
    __tablename__ = "production_batch_inputs"

    id: Mapped[int] = mapped_column(primary_key=True)
    batch_id: Mapped[int] = mapped_column(
        ForeignKey("production_batches.id", ondelete="CASCADE"), index=True, nullable=False
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    quantity: Mapped[Decimal] = mapped_column(Quantity, nullable=False)
    unit_cost: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    line_cost: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)

    batch: Mapped[ProductionBatch] = relationship(back_populates="inputs")
    product: Mapped[Product] = relationship(lazy="joined")  # noqa: F821

    __table_args__ = (CheckConstraint("quantity > 0", name="input_quantity_positive"),)
