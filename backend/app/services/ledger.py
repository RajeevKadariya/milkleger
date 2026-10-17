"""Party balances and statements.

Balances are always *derived* from postings (never stored as a mutable
counter), so they cannot drift out of sync with the underlying documents.
"""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.db.types import money, qty
from app.models.customer import Customer
from app.models.enums import DocumentStatus
from app.models.milk import MilkCollection
from app.models.party import Farmer, FarmerPayment
from app.models.sales import Payment, Sale

ZERO_MONEY = Decimal("0.00")
ZERO_QTY = Decimal("0.000")


def _sum(db: Session, stmt) -> Decimal:
    return db.scalar(stmt) or Decimal("0")


# --------------------------------------------------------------------------- #
# Farmers (payables)
# --------------------------------------------------------------------------- #
def farmer_totals(db: Session, farmer_id: int) -> dict[str, Decimal]:
    total_liters = _sum(
        db,
        select(func.coalesce(func.sum(MilkCollection.quantity_liters), 0)).where(
            MilkCollection.farmer_id == farmer_id,
            MilkCollection.is_reversed.is_(False),
        ),
    )
    total_amount = _sum(
        db,
        select(func.coalesce(func.sum(MilkCollection.amount), 0)).where(
            MilkCollection.farmer_id == farmer_id,
            MilkCollection.is_reversed.is_(False),
        ),
    )
    total_paid = _sum(
        db,
        select(func.coalesce(func.sum(FarmerPayment.amount), 0)).where(
            FarmerPayment.farmer_id == farmer_id
        ),
    )
    farmer = db.get(Farmer, farmer_id)
    if farmer is None:
        raise NotFoundError(f"farmer {farmer_id} not found")
    opening = money(farmer.opening_balance)
    return {
        "opening_balance": opening,
        "total_liters": qty(total_liters),
        "total_amount": money(total_amount),
        "total_paid": money(total_paid),
        "balance_payable": money(opening + money(total_amount) - money(total_paid)),
    }


def farmer_statement(
    db: Session,
    farmer_id: int,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
) -> dict:
    farmer = db.get(Farmer, farmer_id)
    if farmer is None:
        raise NotFoundError(f"farmer {farmer_id} not found")

    lines: list[dict] = []
    balance = money(farmer.opening_balance)
    lines.append(
        {
            "date": farmer.created_at.date() if farmer.created_at else dt.date.today(),
            "kind": "opening",
            "reference": "Opening balance",
            "debit": ZERO_MONEY,
            "credit": ZERO_MONEY,
            "balance": balance,
        }
    )

    rows: list[tuple[dt.date, str, str, Decimal, Decimal]] = []
    q = select(MilkCollection).where(MilkCollection.farmer_id == farmer_id)
    if date_from:
        q = q.where(MilkCollection.collection_date >= date_from)
    if date_to:
        q = q.where(MilkCollection.collection_date <= date_to)
    for c in db.scalars(q.order_by(MilkCollection.collection_date, MilkCollection.id)):
        rows.append(
            (
                c.collection_date,
                "milk",
                f"{c.shift.value.title()} collection {c.quantity_liters} L"
                + (" (reversed)" if c.is_reversed else ""),
                money(c.amount) if not c.is_reversed else ZERO_MONEY,
                ZERO_MONEY,
            )
        )

    pq = select(FarmerPayment).where(FarmerPayment.farmer_id == farmer_id)
    if date_from:
        pq = pq.where(FarmerPayment.payment_date >= date_from)
    if date_to:
        pq = pq.where(FarmerPayment.payment_date <= date_to)
    for p in db.scalars(pq.order_by(FarmerPayment.payment_date, FarmerPayment.id)):
        rows.append(
            (
                p.payment_date,
                "payment",
                f"Payment {p.method.value}" + (f" · {p.reference}" if p.reference else ""),
                ZERO_MONEY,
                money(p.amount),
            )
        )

    rows.sort(key=lambda r: (r[0], r[1]))
    for when, kind, ref, debit, credit in rows:
        balance = money(balance + debit - credit)
        lines.append(
            {
                "date": when,
                "kind": kind,
                "reference": ref,
                "debit": debit,
                "credit": credit,
                "balance": balance,
            }
        )

    return {"farmer": farmer, "lines": lines, "closing_balance": balance}


# --------------------------------------------------------------------------- #
# Customers (receivables)
# --------------------------------------------------------------------------- #
def customer_totals(db: Session, customer_id: int) -> dict[str, Decimal | bool]:
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise NotFoundError(f"customer {customer_id} not found")

    total_invoiced = _sum(
        db,
        select(func.coalesce(func.sum(Sale.total), 0)).where(
            Sale.customer_id == customer_id,
            Sale.status == DocumentStatus.POSTED,
        ),
    )
    total_paid = _sum(
        db,
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.customer_id == customer_id,
            Payment.is_reversed.is_(False),
        ),
    )
    opening = money(customer.opening_balance)
    invoiced = money(total_invoiced)
    paid = money(total_paid)
    balance = money(opening + invoiced - paid)
    limit = money(customer.credit_limit)
    return {
        "opening_balance": opening,
        "total_invoiced": invoiced,
        "total_paid": paid,
        "balance_due": balance,
        "credit_limit": limit,
        "credit_available": money(limit - balance),
        "is_over_limit": bool(limit > 0 and balance > limit),
    }


def customer_statement(
    db: Session,
    customer_id: int,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
) -> dict:
    customer = db.get(Customer, customer_id)
    if customer is None:
        raise NotFoundError(f"customer {customer_id} not found")

    balance = money(customer.opening_balance)
    lines: list[dict] = [
        {
            "date": customer.created_at.date() if customer.created_at else dt.date.today(),
            "kind": "opening",
            "reference": "Opening balance",
            "debit": ZERO_MONEY,
            "credit": ZERO_MONEY,
            "balance": balance,
        }
    ]

    rows: list[tuple[dt.date, str, str, Decimal, Decimal]] = []
    sq = select(Sale).where(Sale.customer_id == customer_id)
    if date_from:
        sq = sq.where(Sale.sale_date >= date_from)
    if date_to:
        sq = sq.where(Sale.sale_date <= date_to)
    for s in db.scalars(sq.order_by(Sale.sale_date, Sale.id)):
        debit = money(s.total) if s.status == DocumentStatus.POSTED else ZERO_MONEY
        rows.append(
            (
                s.sale_date,
                "invoice",
                f"Invoice {s.invoice_number}"
                + (f" ({s.status.value})" if s.status != DocumentStatus.POSTED else ""),
                debit,
                ZERO_MONEY,
            )
        )

    pq = select(Payment).where(Payment.customer_id == customer_id)
    if date_from:
        pq = pq.where(Payment.payment_date >= date_from)
    if date_to:
        pq = pq.where(Payment.payment_date <= date_to)
    for p in db.scalars(pq.order_by(Payment.payment_date, Payment.id)):
        credit = ZERO_MONEY if p.is_reversed else money(p.amount)
        rows.append(
            (
                p.payment_date,
                "receipt",
                f"Receipt {p.receipt_number}"
                + (" (reversed)" if p.is_reversed else ""),
                ZERO_MONEY,
                credit,
            )
        )

    rows.sort(key=lambda r: (r[0], r[1]))
    for when, kind, ref, debit, credit in rows:
        balance = money(balance + debit - credit)
        lines.append(
            {
                "date": when,
                "kind": kind,
                "reference": ref,
                "debit": debit,
                "credit": credit,
                "balance": balance,
            }
        )

    return {
        "customer": customer,
        "opening_balance": money(customer.opening_balance),
        "closing_balance": balance,
        "lines": lines,
        "totals": customer_totals(db, customer_id),
    }
