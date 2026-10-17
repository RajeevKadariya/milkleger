"""Production batches and inventory integrity."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from app.models.enums import MovementType
from tests.conftest import receive

TODAY = dt.date.today()


def make_batch(client, headers, output_id, output_qty, inputs, **extra):
    payload = {
        "production_date": TODAY.isoformat(),
        "output_product_id": output_id,
        "output_quantity": output_qty,
        "inputs": inputs,
        **extra,
    }
    return client.post("/api/v1/production-batches", headers=headers, json=payload)


def test_batch_consumes_inputs_and_creates_output(client, admin_headers, catalog):
    receive(client, admin_headers, catalog["raw"].id, "100", "42.00")

    response = make_batch(
        client,
        admin_headers,
        catalog["paneer"].id,
        "15",
        [{"product_id": catalog["raw"].id, "quantity": "90"}],
        waste_quantity="6",
        overhead_cost="300.00",
        notes="Morning vat",
    )
    assert response.status_code == 201, response.text
    batch = response.json()

    assert batch["batch_code"].startswith("BATCH-")
    assert batch["status"] == "completed"
    # 90 L * 42 = 3780 raw cost, + 300 overhead = 4080 over 15 kg
    assert Decimal(batch["input_cost_total"]) == Decimal("3780.00")
    assert Decimal(batch["total_cost"]) == Decimal("4080.00")
    assert Decimal(batch["output_unit_cost"]) == Decimal("272.00")
    assert Decimal(batch["yield_percent"]) == Decimal("16.67")

    raw = client.get(f"/api/v1/products/{catalog['raw'].id}", headers=admin_headers).json()
    paneer = client.get(f"/api/v1/products/{catalog['paneer'].id}", headers=admin_headers).json()
    assert Decimal(raw["quantity_on_hand"]) == Decimal("10.000")
    assert Decimal(paneer["quantity_on_hand"]) == Decimal("15.000")
    assert Decimal(paneer["average_cost"]) == Decimal("272.00")


def test_batch_fails_when_input_stock_is_short(client, admin_headers, catalog):
    receive(client, admin_headers, catalog["raw"].id, "10", "42.00")
    response = make_batch(
        client,
        admin_headers,
        catalog["paneer"].id,
        "2",
        [{"product_id": catalog["raw"].id, "quantity": "50"}],
    )
    assert response.status_code == 409
    assert response.json()["code"] == "insufficient_stock"
    assert client.get("/api/v1/production-batches", headers=admin_headers).json()["total"] == 0
    raw = client.get(f"/api/v1/products/{catalog['raw'].id}", headers=admin_headers).json()
    assert Decimal(raw["quantity_on_hand"]) == Decimal("10.000")


def test_draft_batch_can_be_completed_later(client, admin_headers, catalog):
    receive(client, admin_headers, catalog["raw"].id, "50", "42.00")
    draft = client.post(
        "/api/v1/production-batches?complete=false",
        headers=admin_headers,
        json={
            "production_date": TODAY.isoformat(),
            "output_product_id": catalog["curd"].id,
            "output_quantity": "20",
            "inputs": [{"product_id": catalog["raw"].id, "quantity": "20"}],
        },
    )
    assert draft.status_code == 201
    assert draft.json()["status"] == "draft"

    # no stock moved yet
    raw = client.get(f"/api/v1/products/{catalog['raw'].id}", headers=admin_headers).json()
    assert Decimal(raw["quantity_on_hand"]) == Decimal("50.000")

    completed = client.post(
        f"/api/v1/production-batches/{draft.json()['id']}/complete", headers=admin_headers
    )
    assert completed.status_code == 200
    assert completed.json()["status"] == "completed"
    raw = client.get(f"/api/v1/products/{catalog['raw'].id}", headers=admin_headers).json()
    assert Decimal(raw["quantity_on_hand"]) == Decimal("30.000")

    again = client.post(
        f"/api/v1/production-batches/{draft.json()['id']}/complete", headers=admin_headers
    )
    assert again.status_code == 409


def test_batch_validation(client, admin_headers, catalog):
    receive(client, admin_headers, catalog["raw"].id, "50", "42.00")

    same_product = make_batch(
        client,
        admin_headers,
        catalog["raw"].id,
        "5",
        [{"product_id": catalog["raw"].id, "quantity": "5"}],
    )
    assert same_product.status_code == 422

    duplicate_input = make_batch(
        client,
        admin_headers,
        catalog["paneer"].id,
        "5",
        [
            {"product_id": catalog["raw"].id, "quantity": "5"},
            {"product_id": catalog["raw"].id, "quantity": "5"},
        ],
    )
    assert duplicate_input.status_code == 422

    no_inputs = make_batch(client, admin_headers, catalog["paneer"].id, "5", [])
    assert no_inputs.status_code == 422

    negative_output = make_batch(
        client,
        admin_headers,
        catalog["paneer"].id,
        "-1",
        [{"product_id": catalog["raw"].id, "quantity": "5"}],
    )
    assert negative_output.status_code == 422


def test_batch_reversal_restores_inputs_and_removes_output(
    client, admin_headers, catalog
):
    receive(client, admin_headers, catalog["raw"].id, "100", "42.00")
    batch = make_batch(
        client,
        admin_headers,
        catalog["paneer"].id,
        "15",
        [{"product_id": catalog["raw"].id, "quantity": "90"}],
    ).json()

    reversed_response = client.post(
        f"/api/v1/production-batches/{batch['id']}/reverse",
        headers=admin_headers,
        json={"reason": "quality failure"},
    )
    assert reversed_response.status_code == 200
    assert reversed_response.json()["status"] == "reversed"

    raw = client.get(f"/api/v1/products/{catalog['raw'].id}", headers=admin_headers).json()
    paneer = client.get(f"/api/v1/products/{catalog['paneer'].id}", headers=admin_headers).json()
    assert Decimal(raw["quantity_on_hand"]) == Decimal("100.000")
    assert Decimal(paneer["quantity_on_hand"]) == Decimal("0.000")

    assert (
        client.post(
            f"/api/v1/production-batches/{batch['id']}/reverse",
            headers=admin_headers,
            json={"reason": "again"},
        ).status_code
        == 409
    )


def test_cannot_reverse_batch_whose_output_was_sold(
    client, admin_headers, customer, catalog
):
    receive(client, admin_headers, catalog["raw"].id, "100", "42.00")
    batch = make_batch(
        client,
        admin_headers,
        catalog["paneer"].id,
        "15",
        [{"product_id": catalog["raw"].id, "quantity": "90"}],
    ).json()

    sale = client.post(
        "/api/v1/sales",
        headers=admin_headers,
        json={
            "customer_id": customer.id,
            "sale_date": TODAY.isoformat(),
            "sale_type": "cash",
            "items": [{"product_id": catalog["paneer"].id, "quantity": "15"}],
        },
    )
    assert sale.status_code == 201

    reversal = client.post(
        f"/api/v1/production-batches/{batch['id']}/reverse",
        headers=admin_headers,
        json={"reason": "oops"},
    )
    assert reversal.status_code == 409
    assert "Insufficient stock" in reversal.json()["detail"]


def test_staff_cannot_reverse_batch(client, admin_headers, staff_headers, catalog):
    receive(client, admin_headers, catalog["raw"].id, "50", "42.00")
    batch = make_batch(
        client,
        staff_headers,
        catalog["curd"].id,
        "10",
        [{"product_id": catalog["raw"].id, "quantity": "20"}],
    ).json()
    response = client.post(
        f"/api/v1/production-batches/{batch['id']}/reverse",
        headers=staff_headers,
        json={"reason": "try"},
    )
    assert response.status_code == 403


def test_manual_stock_adjustment_and_spoilage(client, admin_headers, catalog):
    receive(client, admin_headers, catalog["curd"].id, "20", "60.00")

    spoilage = client.post(
        f"/api/v1/products/{catalog['curd'].id}/adjust",
        headers=admin_headers,
        json={
            "quantity_delta": "-3.5",
            "movement_type": "spoilage",
            "reason": "spoiled in transit",
        },
    )
    assert spoilage.status_code == 201
    assert spoilage.json()["movement_type"] == "spoilage"
    assert Decimal(spoilage.json()["balance_after"]) == Decimal("16.500")

    negative_purchase = client.post(
        f"/api/v1/products/{catalog['curd'].id}/adjust",
        headers=admin_headers,
        json={"quantity_delta": "-1", "movement_type": "purchase", "reason": "nope"},
    )
    assert negative_purchase.status_code == 422

    overdraw = client.post(
        f"/api/v1/products/{catalog['curd'].id}/adjust",
        headers=admin_headers,
        json={"quantity_delta": "-999", "movement_type": "adjustment", "reason": "too much"},
    )
    assert overdraw.status_code == 409

    zero = client.post(
        f"/api/v1/products/{catalog['curd'].id}/adjust",
        headers=admin_headers,
        json={"quantity_delta": "0", "movement_type": "adjustment", "reason": "no change"},
    )
    assert zero.status_code == 422


def test_movement_ledger_is_a_running_balance(client, admin_headers, catalog):
    receive(client, admin_headers, catalog["raw"].id, "100", "42.00")
    make_batch(
        client,
        admin_headers,
        catalog["paneer"].id,
        "15",
        [{"product_id": catalog["raw"].id, "quantity": "90"}],
    )
    response = client.get(
        f"/api/v1/products/{catalog['raw'].id}/movements", headers=admin_headers
    ).json()
    balance = Decimal("0.000")
    for movement in sorted(response["items"], key=lambda m: m["id"]):
        balance += Decimal(movement["quantity"])
        assert Decimal(movement["balance_after"]) == balance
    assert balance == Decimal("10.000")


def test_inventory_summary_and_low_stock(client, admin_headers, catalog):
    receive(client, admin_headers, catalog["milk"].id, "5", "42.00")

    summary = client.get("/api/v1/inventory/summary", headers=admin_headers).json()
    assert Decimal(summary["stock_value"]) == Decimal("210.00")
    assert summary["product_count"] == 4
    # milk (5 < 10) and paneer/curd (0 < 3/2) are low; raw milk has no reorder level
    assert summary["low_stock_count"] == 3

    low = client.get("/api/v1/inventory?low_stock_only=true", headers=admin_headers).json()
    assert low["total"] == 3

    non_zero = client.get("/api/v1/inventory?include_zero=false", headers=admin_headers).json()
    assert non_zero["total"] == 1


def test_product_crud_and_cannot_deactivate_with_stock(client, admin_headers):
    created = client.post(
        "/api/v1/products",
        headers=admin_headers,
        json={
            "name": "Kheer Mix",
            "category": "other",
            "unit": "kilogram",
            "unit_price": "150.00",
            "opening_stock": "4",
            "cost_price": "100.00",
        },
    )
    assert created.status_code == 201, created.text
    product = created.json()
    assert product["sku"].startswith("PRD-")
    assert Decimal(product["quantity_on_hand"]) == Decimal("4.000")
    assert product["stock_value"] == "400.00"

    blocked = client.delete(f"/api/v1/products/{product['id']}", headers=admin_headers)
    assert blocked.status_code == 409

    client.post(
        f"/api/v1/products/{product['id']}/adjust",
        headers=admin_headers,
        json={"quantity_delta": "-4", "movement_type": "adjustment", "reason": "wrote off"},
    )
    assert client.delete(f"/api/v1/products/{product['id']}", headers=admin_headers).status_code == 200

    duplicate_sku = client.post(
        "/api/v1/products",
        headers=admin_headers,
        json={"name": "Clash", "sku": product["sku"]},
    )
    assert duplicate_sku.status_code == 409
