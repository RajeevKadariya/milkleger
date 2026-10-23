"""Recurring customer deliveries.

Two ideas live here:

* :class:`CustomerDeliveryProfile` — a customer's *saved* daily quantity for a
  shift. It is only changed by an explicit "set as usual" action.
* :class:`DeliveryRegister` / :class:`DeliveryItem` — one confirmed register per
  date + shift. Items snapshot the usual quantity and the price so later edits
  to a profile never rewrite history.
"""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.db.types import Money, Quantity
from app.models.enums import Shift, enum_column


class CustomerDeliveryProfile(Base, TimestampMixin):
    """A standing delivery arrangement for one customer, product and shift.

    A customer can have several products on the same round (milk, curd,
    paneer, …), so the unique key includes the product.
    """

    __tablename__ = "customer_delivery_profiles"

    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    shift: Mapped[Shift] = mapped_column(enum_column(Shift, "shift"), nullable=False, index=True)
    default_quantity: Mapped[Decimal] = mapped_column(Quantity, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, index=True)
    notes: Mapped[str | None] = mapped_column(Text)

    customer: Mapped[Customer] = relationship(lazy="joined")  # noqa: F821
    product: Mapped[Product] = relationship(lazy="joined")  # noqa: F821

    __table_args__ = (
        UniqueConstraint(
            "customer_id",
            "product_id",
            "shift",
            name="uq_customer_delivery_profiles_customer_product_shift",
        ),
        CheckConstraint("default_quantity > 0", name="default_quantity_positive"),
    )


class DeliveryRegister(Base, TimestampMixin):
    """All deliveries confirmed for one date and shift."""

    __tablename__ = "delivery_registers"

    id: Mapped[int] = mapped_column(primary_key=True)
    register_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    shift: Mapped[Shift] = mapped_column(enum_column(Shift, "shift"), nullable=False, index=True)
    total_quantity: Mapped[Decimal] = mapped_column(
        Quantity, default=Decimal("0.000"), nullable=False
    )
    total_amount: Mapped[Decimal] = mapped_column(
        Money, default=Decimal("0.00"), nullable=False
    )
    item_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)

    confirmed_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    confirmed_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    correction_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_corrected_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    last_corrected_at: Mapped[dt.datetime | None] = mapped_column(DateTime(timezone=True))
    last_correction_reason: Mapped[str | None] = mapped_column(Text)
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )

    items: Mapped[list[DeliveryItem]] = relationship(
        back_populates="register",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="DeliveryItem.id",
    )
    confirmed_by: Mapped[User | None] = relationship(  # noqa: F821
        foreign_keys=[confirmed_by_id], lazy="joined"
    )
    last_corrected_by: Mapped[User | None] = relationship(  # noqa: F821
        foreign_keys=[last_corrected_by_id], lazy="joined"
    )

    __table_args__ = (
        UniqueConstraint("register_date", "shift", name="uq_delivery_registers_date_shift"),
        CheckConstraint("total_quantity >= 0", name="total_quantity_non_negative"),
        CheckConstraint("total_amount >= 0", name="total_amount_non_negative"),
        CheckConstraint("item_count >= 0", name="item_count_non_negative"),
        Index("ix_delivery_registers_date_shift", "register_date", "shift"),
    )


class DeliveryItem(Base):
    """One product delivered to one customer inside a register.

    ``usual_quantity`` and ``unit_price`` are snapshots. Changing a profile's
    default later must not alter registers that were already confirmed.

    ``profile_id`` is null for a one-off extra product that is not part of the
    customer's standing order. For those rows ``usual_quantity`` mirrors the
    ordered quantity (there is no "usual"), and skipping is not allowed — the
    line is removed instead.
    """

    __tablename__ = "delivery_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    register_id: Mapped[int] = mapped_column(
        ForeignKey("delivery_registers.id", ondelete="CASCADE"), index=True, nullable=False
    )
    customer_id: Mapped[int] = mapped_column(
        ForeignKey("customers.id", ondelete="RESTRICT"), index=True, nullable=False
    )
    product_id: Mapped[int | None] = mapped_column(
        ForeignKey("products.id", ondelete="RESTRICT"), index=True
    )
    profile_id: Mapped[int | None] = mapped_column(
        ForeignKey("customer_delivery_profiles.id", ondelete="SET NULL"), index=True
    )
    usual_quantity: Mapped[Decimal] = mapped_column(Quantity, nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Quantity, nullable=False)
    unit_price: Mapped[Decimal] = mapped_column(Money, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Money, nullable=False)
    is_skipped: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)

    register: Mapped[DeliveryRegister] = relationship(back_populates="items")
    customer: Mapped[Customer] = relationship(lazy="joined")  # noqa: F821
    product: Mapped[Product | None] = relationship(lazy="joined")  # noqa: F821

    __table_args__ = (
        UniqueConstraint(
            "register_id",
            "customer_id",
            "product_id",
            name="uq_delivery_items_register_customer_product",
        ),
        CheckConstraint("usual_quantity > 0", name="usual_quantity_positive"),
        CheckConstraint("quantity >= 0", name="quantity_non_negative"),
        CheckConstraint("unit_price >= 0", name="unit_price_non_negative"),
        CheckConstraint("amount >= 0", name="amount_non_negative"),
    )
