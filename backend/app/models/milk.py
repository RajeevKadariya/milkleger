from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, Date, ForeignKey, Index, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.db.types import Money, Percentage, Quantity
from app.models.enums import Shift, enum_column


class MilkCollection(Base, TimestampMixin):
    """One weighing of milk from a farmer, on a date, in a shift."""

    __tablename__ = "milk_collections"

    id: Mapped[int] = mapped_column(primary_key=True)
    farmer_id: Mapped[int] = mapped_column(
        ForeignKey("farmers.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    collection_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    shift: Mapped[Shift] = mapped_column(
        enum_column(Shift, "shift"), nullable=False, index=True
    )
    quantity_liters: Mapped[Decimal] = mapped_column(Quantity, nullable=False)
    fat_percent: Mapped[Decimal | None] = mapped_column(Percentage)
    snf_percent: Mapped[Decimal | None] = mapped_column(Percentage)
    rate_per_liter: Mapped[Decimal] = mapped_column(Money, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Money, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    is_reversed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    reversal_reason: Mapped[str | None] = mapped_column(Text)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    farmer: Mapped[Farmer] = relationship(back_populates="collections", lazy="joined")  # noqa: F821

    __table_args__ = (
        CheckConstraint("quantity_liters > 0", name="quantity_positive"),
        CheckConstraint("rate_per_liter >= 0", name="rate_non_negative"),
        Index("ix_milk_collections_date_shift", "collection_date", "shift"),
    )
