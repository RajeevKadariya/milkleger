"""Sales invoices, receipts, and their reversals."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import (
    AlreadyReversedError,
    ConflictError,
    NotFoundError,
    ValidationError,
)
from app.db.session import supports_row_locking
from app.db.types import money, qty
from app.models.customer import Customer
from app.models.enums import DocumentStatus, MovementType, PaymentMethod, SaleType
from app.models.product import Product
from app.models.sales import Payment, Sale, SaleItem
from app.models.user import User
from app.services import audit, inventory
from app.services.numbering import assign_number, placeholder

ZERO = Decimal("0.00")


def _lock_customer(db: Session, customer_id: int) -> Customer:
    stmt = select(Customer).where(Customer.id == customer_id)
    if supports_row_locking():
        stmt = stmt.with_for_update()
    customer = db.scalar(stmt)
    if customer is None:
        raise NotFoundError(f"customer {customer_id} not found")
    if not customer.is_active:
        raise ValidationError(f"customer '{customer.name}' is inactive")
    return customer


def create_sale(db: Session, *, actor: User | None, data) -> Sale:
    """Create an invoice, issuing stock atomically.

    Raises :class:`InsufficientStockError` (HTTP 409) if any line cannot be
    fulfilled — in which case nothing is written.
    """
    customer = _lock_customer(db, data.customer_id)

    product_ids = [item.product_id for item in data.items]
    products = {
        p.id: p
        for p in db.scalars(select(Product).where(Product.id.in_(product_ids)))
    }
    missing = [pid for pid in product_ids if pid not in products]
    if missing:
        raise ValidationError(f"unknown product id(s): {missing}")
    for pid in product_ids:
        if not products[pid].is_active:
            raise ValidationError(f"product '{products[pid].name}' is inactive")
        if not products[pid].is_sellable:
            raise ValidationError(f"product '{products[pid].name}' is not sellable")

    sale = Sale(
        invoice_number=placeholder("INV"),
        customer_id=customer.id,
        sale_date=data.sale_date,
        sale_type=data.sale_type,
        status=DocumentStatus.POSTED,
        subtotal=ZERO,
        discount=money(data.discount),
        total=ZERO,
        amount_paid=ZERO,
        balance_due=ZERO,
        cost_of_goods=ZERO,
        notes=data.notes,
        created_by_id=actor.id if actor else None,
    )
    db.add(sale)
    db.flush()
    assign_number(db, sale, "invoice_number", "INV", when=data.sale_date)

    subtotal = ZERO
    cogs = ZERO
    for line in data.items:
        product = products[line.product_id]
        quantity = qty(line.quantity)
        unit_price = money(line.unit_price if line.unit_price is not None else product.unit_price)
        if unit_price < 0:
            raise ValidationError("unit price cannot be negative")

        movement = inventory.issue_stock(
            db,
            product.id,
            quantity,
            movement_type=MovementType.SALE,
            occurred_on=data.sale_date,
            reference_type="sale",
            reference_id=sale.id,
            notes=f"Sale {sale.invoice_number}",
            actor_id=actor.id if actor else None,
        )
        line_total = money(quantity * unit_price)
        line_cost = money(abs(movement.quantity) * movement.unit_cost)
        subtotal = money(subtotal + line_total)
        cogs = money(cogs + line_cost)

        db.add(
            SaleItem(
                sale_id=sale.id,
                product_id=product.id,
                quantity=quantity,
                unit_price=unit_price,
                line_total=line_total,
                unit_cost=money(movement.unit_cost),
                line_cost=line_cost,
            )
        )

    discount = money(data.discount)
    if discount > subtotal:
        raise ValidationError("discount cannot exceed the invoice subtotal")
    total = money(subtotal - discount)

    if data.sale_type == SaleType.CASH and data.amount_paid == 0:
        # Cash sales default to settled; a credit sale defaults to unpaid.
        amount_paid = total
    else:
        amount_paid = money(data.amount_paid)
    if amount_paid > total:
        raise ValidationError("amount paid cannot exceed the invoice total")

    balance_due = money(total - amount_paid)

    if data.sale_type == SaleType.CREDIT and balance_due > 0:
        limit = money(customer.credit_limit)
        if limit > 0:
            from app.services import ledger

            current = ledger.customer_totals(db, customer.id)
            projected = money(current["balance_due"] + balance_due)
            if projected > limit:
                raise ConflictError(
                    f"credit limit exceeded for {customer.name}: "
                    f"limit {limit}, projected balance {projected}",
                    details={
                        "credit_limit": str(limit),
                        "current_balance": str(current["balance_due"]),
                        "invoice_balance": str(balance_due),
                    },
                )

    sale.subtotal = subtotal
    sale.total = total
    sale.cost_of_goods = cogs
    sale.amount_paid = amount_paid
    sale.balance_due = balance_due

    if amount_paid > 0:
        receipt = Payment(
            receipt_number=placeholder("RCP"),
            customer_id=customer.id,
            sale_id=sale.id,
            amount=amount_paid,
            payment_date=data.sale_date,
            method=data.payment_method,
            notes=f"Payment with invoice {sale.invoice_number}",
            created_by_id=actor.id if actor else None,
        )
        db.add(receipt)
        db.flush()
        assign_number(db, receipt, "receipt_number", "RCP", when=data.sale_date)

    audit.record(
        db,
        actor=actor,
        action="sale.create",
        entity_type="sale",
        entity_id=sale.id,
        summary=f"Invoice {sale.invoice_number} for {customer.name}: {total}",
        changes={
            "customer_id": customer.id,
            "sale_type": data.sale_type.value,
            "subtotal": subtotal,
            "discount": discount,
            "total": total,
            "amount_paid": amount_paid,
            "cost_of_goods": cogs,
            "items": len(data.items),
        },
    )
    db.flush()
    return sale


def reverse_sale(db: Session, *, actor: User | None, sale: Sale, reason: str) -> Sale:
    """Void an invoice: return stock, reverse receipts, keep the record."""
    if sale.status == DocumentStatus.REVERSED:
        raise AlreadyReversedError(f"invoice {sale.invoice_number} is already reversed")

    for item in sale.items:
        inventory.receive_stock(
            db,
            item.product_id,
            item.quantity,
            unit_cost=item.unit_cost,
            movement_type=MovementType.REVERSAL,
            occurred_on=dt.date.today(),
            reference_type="sale_reversal",
            reference_id=sale.id,
            notes=f"Reversal of {sale.invoice_number}: {reason}",
            actor_id=actor.id if actor else None,
        )

    reversed_receipts = 0
    for payment in sale.payments:
        if not payment.is_reversed:
            payment.is_reversed = True
            payment.reversal_reason = f"invoice {sale.invoice_number} reversed"
            reversed_receipts += 1

    sale.status = DocumentStatus.REVERSED
    sale.reversal_reason = reason

    # Mark the credit sale's balance as void; the sale no longer contributes to
    # receivables because only POSTED invoices are counted.
    audit.record(
        db,
        actor=actor,
        action="sale.reverse",
        entity_type="sale",
        entity_id=sale.id,
        summary=f"Reversed invoice {sale.invoice_number}: {reason}",
        changes={
            "invoice_number": sale.invoice_number,
            "total": sale.total,
            "reason": reason,
            "receipts_reversed": reversed_receipts,
            "stock_returned": len(sale.items),
        },
    )
    db.flush()
    return sale


def create_payment(db: Session, *, actor: User | None, data) -> Payment:
    customer = _lock_customer(db, data.customer_id)
    amount = money(data.amount)

    sale: Sale | None = None
    if data.sale_id is not None:
        sale = db.get(Sale, data.sale_id)
        if sale is None:
            raise NotFoundError(f"invoice {data.sale_id} not found")
        if sale.customer_id != customer.id:
            raise ValidationError("invoice does not belong to the selected customer")
        if sale.status == DocumentStatus.REVERSED:
            raise ConflictError("cannot record a payment against a reversed invoice")
        outstanding = money(sale.balance_due)
        if amount > outstanding:
            raise ValidationError(
                f"payment exceeds the outstanding balance of {outstanding} for {sale.invoice_number}"
            )

    payment = Payment(
        receipt_number=placeholder("RCP"),
        customer_id=customer.id,
        sale_id=sale.id if sale else None,
        amount=amount,
        payment_date=data.payment_date,
        method=data.method,
        reference=data.reference,
        notes=data.notes,
        created_by_id=actor.id if actor else None,
    )
    db.add(payment)
    db.flush()
    assign_number(db, payment, "receipt_number", "RCP", when=data.payment_date)

    if sale is not None:
        _recalculate_sale_balance(db, sale)

    audit.record(
        db,
        actor=actor,
        action="payment.create",
        entity_type="payment",
        entity_id=payment.id,
        summary=(
            f"Receipt {payment.receipt_number} from {customer.name}: {amount}"
            + (f" for {sale.invoice_number}" if sale else " (on account)")
        ),
        changes={
            "customer_id": customer.id,
            "sale_id": sale.id if sale else None,
            "amount": amount,
            "method": data.method.value,
        },
    )
    db.flush()
    return payment


def reverse_payment(db: Session, *, actor: User | None, payment: Payment, reason: str) -> Payment:
    if payment.is_reversed:
        raise AlreadyReversedError(f"receipt {payment.receipt_number} is already reversed")
    payment.is_reversed = True
    payment.reversal_reason = reason
    if payment.sale_id:
        sale = db.get(Sale, payment.sale_id)
        if sale is not None:
            _recalculate_sale_balance(db, sale)
    audit.record(
        db,
        actor=actor,
        action="payment.reverse",
        entity_type="payment",
        entity_id=payment.id,
        summary=f"Reversed receipt {payment.receipt_number}: {reason}",
        changes={"amount": payment.amount, "reason": reason, "sale_id": payment.sale_id},
    )
    db.flush()
    return payment


def _recalculate_sale_balance(db: Session, sale: Sale) -> None:
    """Recompute paid/outstanding from the receipts actually on the invoice.

    This queries the database rather than the ``sale.payments`` collection,
    because that relationship may have been loaded before the current receipt
    was added within the same unit of work.
    """
    # Flush first: with autoflush disabled, a receipt just marked as reversed
    # would otherwise still be counted by the query below.
    db.flush()
    paid = db.scalar(
        select(func.coalesce(func.sum(Payment.amount), 0)).where(
            Payment.sale_id == sale.id,
            Payment.is_reversed.is_(False),
        )
    ) or ZERO
    sale.amount_paid = money(paid)
    sale.balance_due = money(money(sale.total) - sale.amount_paid)
    if sale.balance_due < 0:
        # Overpayment sits as a customer credit; clamp the invoice balance.
        sale.balance_due = ZERO
    db.flush()


def payment_method_from(value: str) -> PaymentMethod:  # pragma: no cover - convenience
    return PaymentMethod(value)
