from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import Boolean, Date, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.db.types import Money
from app.models.enums import PaymentMethod, enum_column


class Farmer(Base, TimestampMixin):
    __tablename__ = "farmers"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    phone: Mapped[str | None] = mapped_column(String(32))
    email: Mapped[str | None] = mapped_column(String(255))
    village: Mapped[str | None] = mapped_column(String(120), index=True)
    address: Mapped[str | None] = mapped_column(Text)
    default_rate_per_liter: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"))
    opening_balance: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"))
    notes: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    collections: Mapped[list[MilkCollection]] = relationship(  # noqa: F821
        back_populates="farmer", lazy="noload"
    )
    payments: Mapped[list[FarmerPayment]] = relationship(back_populates="farmer", lazy="noload")

    __table_args__ = (Index("ix_farmers_name_village", "name", "village"),)


class FarmerPayment(Base, TimestampMixin):
    """Money paid *to* a farmer for supplied milk (a settlement)."""

    __tablename__ = "farmer_payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    farmer_id: Mapped[int] = mapped_column(
        ForeignKey("farmers.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    amount: Mapped[Decimal] = mapped_column(Money, nullable=False)
    payment_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    method: Mapped[PaymentMethod] = mapped_column(
        enum_column(PaymentMethod, "payment_method"), default=PaymentMethod.CASH, nullable=False
    )
    reference: Mapped[str | None] = mapped_column(String(120))
    notes: Mapped[str | None] = mapped_column(Text)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    farmer: Mapped[Farmer] = relationship(back_populates="payments", lazy="joined")
