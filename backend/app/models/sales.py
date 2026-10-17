from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    Date,
    ForeignKey,
    Index,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.db.types import Money, Quantity
from app.models.enums import DocumentStatus, PaymentMethod, SaleType, enum_column


class Sale(Base, TimestampMixin):
    """A sales invoice. May be paid in full (cash) or on credit."""

    __tablename__ = "sales"

    id: Mapped[int] = mapped_column(primary_key=True)
    invoice_number: Mapped[str] = mapped_column(
        String(40), unique=True, index=True, nullable=False
    )
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    sale_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    sale_type: Mapped[SaleType] = mapped_column(
        enum_column(SaleType, "sale_type"), nullable=False, index=True
    )
    status: Mapped[DocumentStatus] = mapped_column(
        enum_column(DocumentStatus, "document_status"),
        default=DocumentStatus.POSTED,
        nullable=False,
        index=True,
    )
    subtotal: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    discount: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    total: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    amount_paid: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    balance_due: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    cost_of_goods: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    reversal_reason: Mapped[str | None] = mapped_column(Text)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    customer: Mapped[Customer] = relationship(back_populates="sales", lazy="joined")  # noqa: F821
    items: Mapped[list[SaleItem]] = relationship(
        back_populates="sale", cascade="all, delete-orphan", lazy="selectin"
    )
    payments: Mapped[list[Payment]] = relationship(back_populates="sale", lazy="selectin")

    __table_args__ = (
        CheckConstraint("total >= 0", name="total_non_negative"),
        CheckConstraint("discount >= 0", name="discount_non_negative"),
        Index("ix_sales_date_status", "sale_date", "status"),
        Index("ix_sales_customer_date", "customer_id", "sale_date"),
    )

    @property
    def gross_profit(self) -> Decimal:
        return (self.total - self.cost_of_goods).quantize(Decimal("0.01"))


class SaleItem(Base):
    __tablename__ = "sale_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    sale_id: Mapped[int] = mapped_column(
        ForeignKey("sales.id", ondelete="CASCADE"), index=True, nullable=False
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    quantity: Mapped[Decimal] = mapped_column(Quantity, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Money, nullable=False)
    line_total: Mapped[Decimal] = mapped_column(Money, nullable=False)
    # Cost snapshot at time of sale — needed for accurate historical margins.
    unit_cost: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)
    line_cost: Mapped[Decimal] = mapped_column(Money, default=Decimal("0.00"), nullable=False)

    sale: Mapped[Sale] = relationship(back_populates="items")
    product: Mapped[Product] = relationship(lazy="joined")  # noqa: F821

    __table_args__ = (CheckConstraint("quantity > 0", name="quantity_positive"),)


class Payment(Base, TimestampMixin):
    """Money received *from* a customer. Optionally applied to one invoice.

    ``sale_id`` may be null, meaning the receipt sits on the customer account
    and reduces their overall balance.
    """

    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    receipt_number: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    sale_id: Mapped[int | None] = mapped_column(
        ForeignKey("sales.id", ondelete="RESTRICT"), index=True
    )
    amount: Mapped[Decimal] = mapped_column(Money, nullable=False)
    payment_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    method: Mapped[PaymentMethod] = mapped_column(
        enum_column(PaymentMethod, "payment_method"), default=PaymentMethod.CASH, nullable=False
    )
    reference: Mapped[str | None] = mapped_column(String(120))
    notes: Mapped[str | None] = mapped_column(Text)
    is_reversed: Mapped[bool] = mapped_column(default=False, nullable=False, index=True)
    reversal_reason: Mapped[str | None] = mapped_column(Text)
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    customer: Mapped[Customer] = relationship(back_populates="payments", lazy="joined")  # noqa: F821
    sale: Mapped[Sale | None] = relationship(back_populates="payments", lazy="joined")

    __table_args__ = (CheckConstraint("amount > 0", name="amount_positive"),)
