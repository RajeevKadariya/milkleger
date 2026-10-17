from __future__ import annotations

from decimal import Decimal

from sqlalchemy import Boolean, CheckConstraint, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.db.types import Money


class Customer(Base, TimestampMixin):
    """A buyer of finished goods (shop, hotel, or walk-in retail)."""

    __tablename__ = "customers"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    phone: Mapped[str | None] = mapped_column(String(32))
    email: Mapped[str | None] = mapped_column(String(255))
    address: Mapped[str | None] = mapped_column(Text)
    credit_limit: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"))
    opening_balance: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"))
    is_walk_in: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    sales: Mapped[list[Sale]] = relationship(back_populates="customer", lazy="noload")  # noqa: F821
    payments: Mapped[list[Payment]] = relationship(  # noqa: F821
        back_populates="customer", lazy="noload"
    )

    __table_args__ = (CheckConstraint("credit_limit >= 0", name="credit_limit_non_negative"),)
