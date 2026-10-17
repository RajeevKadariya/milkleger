"""Sales invoices, credit control, receipts and reversals."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import select

from app.models.enums import DocumentStatus, MovementType
from app.models.inventory import InventoryMovement
from app.models.sales import Sale
from tests.conftest import receive

TODAY = dt.date.today()


def make_sale(client, headers, customer_id, product_id, quantity="5", sale_type="cash", **extra):
    payload = {
        "customer_id": customer_id,
        "sale_date": TODAY.isoformat(),
        "sale_type": sale_type,
        "items": [{"product_id": product_id, "quantity": quantity}],
        **extra,
    }
    return client.post("/api/v1/sales", headers=headers, json=payload)


def test_cash_sale_is_settled_and_issues_stock(
    client, db, admin_headers, customer, catalog
):
    receive(client, admin_headers, catalog["milk"].id, "50", "42.00")

    response = make_sale(client, admin_headers, customer.id, catalog["milk"].id, "10")
    assert response.status_code == 201, response.text
    sale = response.json()

    assert sale["invoice_number"].startswith("INV-")
    assert Decimal(sale["subtotal"]) == Decimal("640.00")
    assert Decimal(sale["total"]) == Decimal("640.00")
    assert Decimal(sale["amount_paid"]) == Decimal("640.00")
    assert Decimal(sale["balance_due"]) == Decimal("0.00")
    assert Decimal(sale["cost_of_goods"]) == Decimal("420.00")
    assert sale["status"] == "posted"

    # a receipt was created for the cash collection
    receipts = client.get(f"/api/v1/payments?customer_id={customer.id}", headers=admin_headers).json()
    assert receipts["total"] == 1
    assert Decimal(receipts["items"][0]["amount"]) == Decimal("640.00")

    # stock left the warehouse and the customer owes nothing
    stock = client.get(f"/api/v1/products/{catalog['milk'].id}", headers=admin_headers).json()
    assert Decimal(stock["quantity_on_hand"]) == Decimal("40.000")
    balance = client.get(f"/api/v1/customers/{customer.id}/balance", headers=admin_headers).json()
    assert Decimal(balance["balance_due"]) == Decimal("0.00")


def test_overselling_is_refused_with_409(client, admin_headers, customer, catalog):
    receive(client, admin_headers, catalog["paneer"].id, "3", "280.00")

    too_many = make_sale(client, admin_headers, customer.id, catalog["paneer"].id, "5")
    assert too_many.status_code == 409
    body = too_many.json()
    assert body["code"] == "insufficient_stock"
    assert body["details"]["available"] == "3.000"
    assert body["details"]["requested"] == "5.000"

    # nothing was written: no invoice, stock unchanged
    assert client.get("/api/v1/sales", headers=admin_headers).json()["total"] == 0
    stock = client.get(f"/api/v1/products/{catalog['paneer'].id}", headers=admin_headers).json()
    assert Decimal(stock["quantity_on_hand"]) == Decimal("3.000")


def test_credit_sale_partial_payment_and_outstanding(client, admin_headers, customer, catalog):
    receive(client, admin_headers, catalog["milk"].id, "100", "42.00")

    sale = make_sale(
        client, admin_headers, customer.id, catalog["milk"].id, "20", "credit"
    ).json()
    assert Decimal(sale["total"]) == Decimal("1280.00")
    assert Decimal(sale["amount_paid"]) == Decimal("0.00")
    assert Decimal(sale["balance_due"]) == Decimal("1280.00")

    balance = client.get(f"/api/v1/customers/{customer.id}/balance", headers=admin_headers).json()
    assert Decimal(balance["balance_due"]) == Decimal("1280.00")
    assert Decimal(balance["credit_available"]) == Decimal("48720.00")

    overpay = client.post(
        "/api/v1/payments",
        headers=admin_headers,
        json={
            "customer_id": customer.id,
            "sale_id": sale["id"],
            "amount": "2000.00",
            "payment_date": TODAY.isoformat(),
        },
    )
    assert overpay.status_code == 422

    partial = client.post(
        "/api/v1/payments",
        headers=admin_headers,
        json={
            "customer_id": customer.id,
            "sale_id": sale["id"],
            "amount": "500.00",
            "payment_date": TODAY.isoformat(),
            "method": "upi",
            "reference": "UPI-1",
        },
    )
    assert partial.status_code == 201, partial.text

    sale_after = client.get(f"/api/v1/sales/{sale['id']}", headers=admin_headers).json()
    assert Decimal(sale_after["amount_paid"]) == Decimal("500.00")
    assert Decimal(sale_after["balance_due"]) == Decimal("780.00")

    balance = client.get(f"/api/v1/customers/{customer.id}/balance", headers=admin_headers).json()
    assert Decimal(balance["balance_due"]) == Decimal("780.00")

    unpaid = client.get("/api/v1/sales?unpaid_only=true", headers=admin_headers).json()
    assert unpaid["total"] == 1


def test_payment_on_account_reduces_balance(client, admin_headers, customer, catalog):
    receive(client, admin_headers, catalog["milk"].id, "100", "42.00")
    make_sale(client, admin_headers, customer.id, catalog["milk"].id, "20", "credit")

    on_account = client.post(
        "/api/v1/payments",
        headers=admin_headers,
        json={
            "customer_id": customer.id,
            "amount": "280.00",
            "payment_date": TODAY.isoformat(),
        },
    )
    assert on_account.status_code == 201
    balance = client.get(f"/api/v1/customers/{customer.id}/balance", headers=admin_headers).json()
    assert Decimal(balance["balance_due"]) == Decimal("1000.00")


def test_credit_limit_is_enforced(client, db, admin_headers, customer, catalog):
    customer.credit_limit = Decimal("500.00")
    db.commit()
    receive(client, admin_headers, catalog["milk"].id, "100", "42.00")

    response = make_sale(client, admin_headers, customer.id, catalog["milk"].id, "20", "credit")
    assert response.status_code == 409
    body = response.json()
    assert "credit limit" in body["detail"].lower()
    assert body["details"]["credit_limit"] == "500.00"


def test_discount_and_validation(client, admin_headers, customer, catalog):
    receive(client, admin_headers, catalog["milk"].id, "50", "42.00")

    discounted = make_sale(
        client, admin_headers, customer.id, catalog["milk"].id, "10", discount="40.00"
    )
    assert discounted.status_code == 201
    assert Decimal(discounted.json()["total"]) == Decimal("600.00")

    too_big = make_sale(
        client, admin_headers, customer.id, catalog["milk"].id, "10", discount="9999.00"
    )
    assert too_big.status_code == 422

    duplicate_lines = client.post(
        "/api/v1/sales",
        headers=admin_headers,
        json={
            "customer_id": customer.id,
            "sale_date": TODAY.isoformat(),
            "sale_type": "cash",
            "items": [
                {"product_id": catalog["milk"].id, "quantity": "1"},
                {"product_id": catalog["milk"].id, "quantity": "1"},
            ],
        },
    )
    assert duplicate_lines.status_code == 422

    empty = client.post(
        "/api/v1/sales",
        headers=admin_headers,
        json={
            "customer_id": customer.id,
            "sale_date": TODAY.isoformat(),
            "items": [],
        },
    )
    assert empty.status_code == 422

    unknown_product = make_sale(client, admin_headers, customer.id, 4242, "1")
    assert unknown_product.status_code == 422


def test_non_sellable_product_cannot_be_sold(client, admin_headers, customer, catalog):
    receive(client, admin_headers, catalog["raw"].id, "50", "42.00")
    response = make_sale(client, admin_headers, customer.id, catalog["raw"].id, "5")
    assert response.status_code == 422
    assert "not sellable" in response.json()["detail"]


def test_reversal_returns_stock_and_voids_receipts(
    client, db, admin_headers, customer, catalog
):
    receive(client, admin_headers, catalog["milk"].id, "50", "42.00")
    sale = make_sale(client, admin_headers, customer.id, catalog["milk"].id, "10").json()

    stock = client.get(f"/api/v1/products/{catalog['milk'].id}", headers=admin_headers).json()
    assert Decimal(stock["quantity_on_hand"]) == Decimal("40.000")

    reversed_response = client.post(
        f"/api/v1/sales/{sale['id']}/reverse",
        headers=admin_headers,
        json={"reason": "customer returned the crate"},
    )
    assert reversed_response.status_code == 200, reversed_response.text
    assert reversed_response.json()["status"] == "reversed"
    assert reversed_response.json()["reversal_reason"] == "customer returned the crate"

    stock = client.get(f"/api/v1/products/{catalog['milk'].id}", headers=admin_headers).json()
    assert Decimal(stock["quantity_on_hand"]) == Decimal("50.000")

    # the invoice row survives for the record
    stored = db.scalar(select(Sale).where(Sale.id == sale["id"]))
    assert stored is not None
    assert stored.status == DocumentStatus.REVERSED
    assert Decimal(stored.total) == Decimal("640.00")

    # the receipt attached to it was reversed, not deleted
    receipts = client.get(
        f"/api/v1/payments?customer_id={customer.id}&include_reversed=true",
        headers=admin_headers,
    ).json()
    assert receipts["total"] == 1
    assert receipts["items"][0]["is_reversed"] is True

    balance = client.get(f"/api/v1/customers/{customer.id}/balance", headers=admin_headers).json()
    assert Decimal(balance["balance_due"]) == Decimal("0.00")

    # reversal is a compensating ledger entry
    movements = client.get(
        f"/api/v1/products/{catalog['milk'].id}/movements", headers=admin_headers
    ).json()
    assert any(m["movement_type"] == MovementType.REVERSAL.value for m in movements["items"])

    # double reversal refused
    assert (
        client.post(
            f"/api/v1/sales/{sale['id']}/reverse",
            headers=admin_headers,
            json={"reason": "again"},
        ).status_code
        == 409
    )


def test_staff_cannot_reverse_financial_documents(
    client, admin_headers, staff_headers, customer, catalog
):
    receive(client, admin_headers, catalog["milk"].id, "20", "42.00")
    sale = make_sale(client, staff_headers, customer.id, catalog["milk"].id, "4").json()

    forbidden = client.post(
        f"/api/v1/sales/{sale['id']}/reverse",
        headers=staff_headers,
        json={"reason": "staff attempt"},
    )
    assert forbidden.status_code == 403
    assert "administrator" in forbidden.json()["detail"].lower()

    assert (
        client.post(
            f"/api/v1/sales/{sale['id']}/reverse",
            headers=admin_headers,
            json={"reason": "admin approved"},
        ).status_code
        == 200
    )


def test_reverse_payment_restores_invoice_balance(client, admin_headers, customer, catalog):
    receive(client, admin_headers, catalog["milk"].id, "50", "42.00")
    sale = make_sale(client, admin_headers, customer.id, catalog["milk"].id, "10", "credit").json()
    payment = client.post(
        "/api/v1/payments",
        headers=admin_headers,
        json={
            "customer_id": customer.id,
            "sale_id": sale["id"],
            "amount": "200.00",
            "payment_date": TODAY.isoformat(),
        },
    ).json()

    assert (
        client.get(f"/api/v1/sales/{sale['id']}", headers=admin_headers).json()["balance_due"]
        == "440.00"
    )

    reversed_payment = client.post(
        f"/api/v1/payments/{payment['id']}/reverse",
        headers=admin_headers,
        json={"reason": "cheque bounced"},
    )
    assert reversed_payment.status_code == 200
    assert reversed_payment.json()["is_reversed"] is True
    assert (
        client.get(f"/api/v1/sales/{sale['id']}", headers=admin_headers).json()["balance_due"]
        == "640.00"
    )
    assert (
        client.post(
            f"/api/v1/payments/{payment['id']}/reverse",
            headers=admin_headers,
            json={"reason": "again"},
        ).status_code
        == 409
    )


def test_cannot_pay_a_reversed_invoice(client, admin_headers, customer, catalog):
    receive(client, admin_headers, catalog["milk"].id, "50", "42.00")
    sale = make_sale(client, admin_headers, customer.id, catalog["milk"].id, "10", "credit").json()
    client.post(
        f"/api/v1/sales/{sale['id']}/reverse",
        headers=admin_headers,
        json={"reason": "mistake"},
    )
    response = client.post(
        "/api/v1/payments",
        headers=admin_headers,
        json={
            "customer_id": customer.id,
            "sale_id": sale["id"],
            "amount": "100.00",
            "payment_date": TODAY.isoformat(),
        },
    )
    assert response.status_code == 409


def test_customer_statement_reflects_invoice_and_receipt(client, admin_headers, customer, catalog):
    receive(client, admin_headers, catalog["milk"].id, "100", "42.00")
    sale = make_sale(client, admin_headers, customer.id, catalog["milk"].id, "20", "credit").json()
    client.post(
        "/api/v1/payments",
        headers=admin_headers,
        json={
            "customer_id": customer.id,
            "sale_id": sale["id"],
            "amount": "300.00",
            "payment_date": TODAY.isoformat(),
        },
    )
    statement = client.get(
        f"/api/v1/customers/{customer.id}/statement", headers=admin_headers
    ).json()
    kinds = [line["kind"] for line in statement["lines"]]
    assert kinds[0] == "opening"
    assert "invoice" in kinds and "receipt" in kinds
    assert Decimal(statement["closing_balance"]) == Decimal("980.00")
    assert Decimal(statement["totals"]["balance_due"]) == Decimal("980.00")


def test_customer_with_outstanding_cannot_be_deactivated(client, admin_headers, customer, catalog):
    receive(client, admin_headers, catalog["milk"].id, "50", "42.00")
    make_sale(client, admin_headers, customer.id, catalog["milk"].id, "5", "credit")
    response = client.delete(f"/api/v1/customers/{customer.id}", headers=admin_headers)
    assert response.status_code == 409
    assert "owes" in response.json()["detail"]


def test_invoice_search_and_filters(client, admin_headers, customer, walk_in_customer, catalog):
    receive(client, admin_headers, catalog["milk"].id, "100", "42.00")
    make_sale(client, admin_headers, customer.id, catalog["milk"].id, "5", "credit")
    make_sale(client, admin_headers, walk_in_customer.id, catalog["milk"].id, "3", "cash")

    credit_only = client.get("/api/v1/sales?sale_type=credit", headers=admin_headers).json()
    assert credit_only["total"] == 1
    assert credit_only["items"][0]["customer_name"] == "Test Customer"

    by_customer = client.get(
        f"/api/v1/sales?customer_id={walk_in_customer.id}", headers=admin_headers
    ).json()
    assert by_customer["total"] == 1

    searched = client.get("/api/v1/sales?q=walk-in", headers=admin_headers).json()
    assert searched["total"] == 1

    movements = client.get(
        f"/api/v1/inventory/movements?product_id={catalog['milk'].id}", headers=admin_headers
    ).json()
    assert movements["total"] == 3  # 1 purchase + 2 sales
