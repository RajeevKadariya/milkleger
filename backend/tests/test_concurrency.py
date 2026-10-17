"""Concurrency: the inventory guard must prevent overselling.

These tests open real, independent database connections in separate threads and
race them against the same stock row.
"""
from __future__ import annotations

import datetime as dt
import threading
from decimal import Decimal

from sqlalchemy import select

from app.core.exceptions import InsufficientStockError
from app.db.session import SessionLocal
from app.models.product import InventoryItem
from app.models.sales import Sale
from app.schemas.sales import SaleCreate, SaleItemCreate
from app.services import inventory, sales
from tests.conftest import receive

TODAY = dt.date.today()


def _stock(product_id: int) -> Decimal:
    session = SessionLocal()
    try:
        item = session.scalar(
            select(InventoryItem).where(InventoryItem.product_id == product_id)
        )
        return Decimal(item.quantity_on_hand)
    finally:
        session.close()


def test_concurrent_sales_cannot_oversell(client, admin_headers, customer, catalog, db):
    receive(client, admin_headers, catalog["milk"].id, "10", "42.00")
    assert _stock(catalog["milk"].id) == Decimal("10.000")

    threads = 8
    quantity = Decimal("3")
    results: list[str] = []
    lock = threading.Lock()
    barrier = threading.Barrier(threads)

    def sell() -> None:
        session = SessionLocal()
        try:
            barrier.wait()
            sales.create_sale(
                session,
                actor=None,
                data=SaleCreate(
                    customer_id=customer.id,
                    sale_date=TODAY,
                    sale_type="credit",
                    items=[SaleItemCreate(product_id=catalog["milk"].id, quantity=quantity)],
                ),
            )
            session.commit()
            outcome = "sold"
        except InsufficientStockError:
            session.rollback()
            outcome = "rejected"
        except Exception as exc:  # pragma: no cover - surfaced in the assertion
            session.rollback()
            outcome = f"error:{type(exc).__name__}"
        finally:
            session.close()
        with lock:
            results.append(outcome)

    workers = [threading.Thread(target=sell) for _ in range(threads)]
    for worker in workers:
        worker.start()
    for worker in workers:
        worker.join(timeout=60)

    assert len(results) == threads
    assert not [r for r in results if r.startswith("error:")], results

    sold = results.count("sold")
    assert sold == 3, results  # 10 units / 3 per sale => at most 3 succeed
    assert results.count("rejected") == threads - sold

    remaining = _stock(catalog["milk"].id)
    assert remaining == Decimal("1.000")
    assert len(list(db.scalars(select(Sale)))) == sold


def test_concurrent_batches_cannot_consume_more_than_available(
    client, admin_headers, catalog
):
    receive(client, admin_headers, catalog["raw"].id, "30", "42.00")

    from app.schemas.production import BatchInputCreate, ProductionBatchCreate
    from app.services import production

    threads = 6
    results: list[str] = []
    lock = threading.Lock()
    barrier = threading.Barrier(threads)

    def consume() -> None:
        session = SessionLocal()
        try:
            barrier.wait()
            production.create_batch(
                session,
                actor=None,
                data=ProductionBatchCreate(
                    production_date=TODAY,
                    output_product_id=catalog["paneer"].id,
                    output_quantity=Decimal("2"),
                    inputs=[
                        BatchInputCreate(product_id=catalog["raw"].id, quantity=Decimal("8"))
                    ],
                ),
                complete=True,
            )
            session.commit()
            outcome = "produced"
        except InsufficientStockError:
            session.rollback()
            outcome = "rejected"
        except Exception as exc:  # pragma: no cover
            session.rollback()
            outcome = f"error:{type(exc).__name__}"
        finally:
            session.close()
        with lock:
            results.append(outcome)

    workers = [threading.Thread(target=consume) for _ in range(threads)]
    for worker in workers:
        worker.start()
    for worker in workers:
        worker.join(timeout=60)

    assert not [r for r in results if r.startswith("error:")], results
    produced = results.count("produced")
    assert produced == 3, results  # 30 / 8 => 3 batches
    assert _stock(catalog["raw"].id) == Decimal("6.000")
    assert _stock(catalog["paneer"].id) == Decimal("6.000")


def test_concurrent_document_numbers_are_unique(client, admin_headers, customer, catalog):
    receive(client, admin_headers, catalog["milk"].id, "400", "42.00")

    threads = 10
    numbers: list[str] = []
    lock = threading.Lock()
    barrier = threading.Barrier(threads)

    def create() -> None:
        session = SessionLocal()
        try:
            barrier.wait()
            sale = sales.create_sale(
                session,
                actor=None,
                data=SaleCreate(
                    customer_id=customer.id,
                    sale_date=TODAY,
                    sale_type="credit",
                    items=[
                        SaleItemCreate(product_id=catalog["milk"].id, quantity=Decimal("1"))
                    ],
                ),
            )
            session.commit()
            number = sale.invoice_number
        except Exception:  # pragma: no cover
            session.rollback()
            number = None
        finally:
            session.close()
        with lock:
            if number:
                numbers.append(number)

    workers = [threading.Thread(target=create) for _ in range(threads)]
    for worker in workers:
        worker.start()
    for worker in workers:
        worker.join(timeout=60)

    assert len(numbers) == threads
    assert len(set(numbers)) == threads
    assert all(n.startswith("INV-") and "TMP" not in n for n in numbers)


def test_moving_average_cost_updates_on_receipt(client, admin_headers, catalog):
    receive(client, admin_headers, catalog["curd"].id, "10", "50.00")
    receive(client, admin_headers, catalog["curd"].id, "10", "70.00")

    product = client.get(f"/api/v1/products/{catalog['curd'].id}", headers=admin_headers).json()
    assert Decimal(product["quantity_on_hand"]) == Decimal("20.000")
    assert Decimal(product["average_cost"]) == Decimal("60.00")
    assert Decimal(product["stock_value"]) == Decimal("1200.00")


def test_receipt_and_issue_preserve_value(client, admin_headers, catalog):
    receive(client, admin_headers, catalog["milk"].id, "100", "42.00")
    response = client.post(
        f"/api/v1/products/{catalog['milk'].id}/adjust",
        headers=admin_headers,
        json={"quantity_delta": "-25", "movement_type": "spoilage", "reason": "leak"},
    ).json()
    assert Decimal(response["unit_cost"]) == Decimal("42.00")
    assert Decimal(response["value"]) == Decimal("1050.00")
    assert Decimal(response["balance_after"]) == Decimal("75.000")
