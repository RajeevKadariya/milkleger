"""Milk procurement: pricing, defaults, stock intake, reversal and reporting."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import select

from app.models.inventory import InventoryMovement


def test_collection_uses_farmer_default_rate_and_posts_stock(
    client, db, admin_headers, farmer, catalog
):
    response = client.post(
        "/api/v1/milk-collections",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "collection_date": dt.date.today().isoformat(),
            "shift": "morning",
            "quantity_liters": "40.500",
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert Decimal(body["rate_per_liter"]) == Decimal("42.00")
    assert Decimal(body["amount"]) == Decimal("1701.00")  # 40.5 * 42
    assert body["farmer_name"] == "Test Farmer"

    movement = db.scalar(
        select(InventoryMovement).where(
            InventoryMovement.reference_type == "milk_collection"
        )
    )
    assert movement is not None
    assert movement.product_id == catalog["raw"].id
    assert Decimal(movement.quantity) == Decimal("40.500")
    assert Decimal(movement.unit_cost) == Decimal("42.00")
    assert Decimal(movement.balance_after) == Decimal("40.500")


def test_collection_explicit_rate_overrides_default(client, admin_headers, farmer):
    response = client.post(
        "/api/v1/milk-collections",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "collection_date": dt.date.today().isoformat(),
            "shift": "evening",
            "quantity_liters": "10",
            "rate_per_liter": "50.00",
            "fat_percent": "4.2",
            "snf_percent": "8.6",
        },
    )
    assert response.status_code == 201
    assert Decimal(response.json()["amount"]) == Decimal("500.00")


def test_collection_validation(client, admin_headers, farmer):
    future = client.post(
        "/api/v1/milk-collections",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "collection_date": (dt.date.today() + dt.timedelta(days=1)).isoformat(),
            "shift": "morning",
            "quantity_liters": "10",
        },
    )
    assert future.status_code == 422

    zero = client.post(
        "/api/v1/milk-collections",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "collection_date": dt.date.today().isoformat(),
            "shift": "morning",
            "quantity_liters": "0",
        },
    )
    assert zero.status_code == 422

    missing_farmer = client.post(
        "/api/v1/milk-collections",
        headers=admin_headers,
        json={
            "farmer_id": 9999,
            "collection_date": dt.date.today().isoformat(),
            "shift": "morning",
            "quantity_liters": "10",
        },
    )
    assert missing_farmer.status_code == 404


def test_farmer_without_rate_needs_explicit_rate(client, db, admin_headers, farmer):
    farmer.default_rate_per_liter = Decimal("0.00")
    db.commit()
    response = client.post(
        "/api/v1/milk-collections",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "collection_date": dt.date.today().isoformat(),
            "shift": "morning",
            "quantity_liters": "5",
        },
    )
    assert response.status_code == 422
    assert "rate" in response.json()["detail"].lower()


def test_summary_splits_shifts(client, admin_headers, farmer):
    today = dt.date.today().isoformat()
    for shift, liters in (("morning", "30"), ("morning", "10"), ("evening", "25")):
        client.post(
            "/api/v1/milk-collections",
            headers=admin_headers,
            json={
                "farmer_id": farmer.id,
                "collection_date": today,
                "shift": shift,
                "quantity_liters": liters,
            },
        )
    summary = client.get(
        f"/api/v1/milk-collections/summary?date_from={today}&date_to={today}",
        headers=admin_headers,
    ).json()
    assert Decimal(summary["total_liters"]) == Decimal("65.000")
    by_shift = {row["shift"]: row for row in summary["by_shift"]}
    assert Decimal(by_shift["morning"]["liters"]) == Decimal("40.000")
    assert Decimal(by_shift["evening"]["liters"]) == Decimal("25.000")
    assert Decimal(summary["average_rate"]) == Decimal("42.00")


def test_reversal_removes_stock_and_balance(client, db, admin_headers, farmer, catalog):
    created = client.post(
        "/api/v1/milk-collections",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "collection_date": dt.date.today().isoformat(),
            "shift": "morning",
            "quantity_liters": "20",
        },
    ).json()

    reversed_response = client.post(
        f"/api/v1/milk-collections/{created['id']}/reverse",
        headers=admin_headers,
        json={"reason": "weighing error"},
    )
    assert reversed_response.status_code == 200
    assert reversed_response.json()["is_reversed"] is True

    balance = client.get(f"/api/v1/farmers/{farmer.id}/balance", headers=admin_headers).json()
    assert Decimal(balance["total_liters"]) == Decimal("0.000")
    assert Decimal(balance["balance_payable"]) == Decimal("0.00")

    # the record itself still exists, with the original amount intact
    still_there = client.get(
        f"/api/v1/milk-collections/{created['id']}", headers=admin_headers
    ).json()
    assert Decimal(still_there["amount"]) == Decimal("840.00")
    assert still_there["reversal_reason"] == "weighing error"

    # reversing twice is refused
    assert (
        client.post(
            f"/api/v1/milk-collections/{created['id']}/reverse",
            headers=admin_headers,
            json={"reason": "again"},
        ).status_code
        == 409
    )


def test_list_supports_pagination_filter_and_search(client, db, admin_headers, farmer, catalog):
    from app.models.party import Farmer

    other = Farmer(code="F-0002", name="Second Farmer", default_rate_per_liter=Decimal("40.00"))
    db.add(other)
    db.commit()

    today = dt.date.today()
    for index in range(12):
        client.post(
            "/api/v1/milk-collections",
            headers=admin_headers,
            json={
                "farmer_id": farmer.id if index % 2 == 0 else other.id,
                "collection_date": (today - dt.timedelta(days=index % 5)).isoformat(),
                "shift": "morning" if index % 2 else "evening",
                "quantity_liters": "10",
            },
        )

    page = client.get(
        "/api/v1/milk-collections?page=1&page_size=5", headers=admin_headers
    ).json()
    assert page["total"] == 12
    assert page["pages"] == 3
    assert len(page["items"]) == 5
    assert len(client.get("/api/v1/milk-collections?page=3&page_size=5", headers=admin_headers).json()["items"]) == 2

    evening = client.get("/api/v1/milk-collections?shift=evening", headers=admin_headers).json()
    assert evening["total"] == 6

    searched = client.get("/api/v1/milk-collections?q=second", headers=admin_headers).json()
    assert searched["total"] == 6

    by_farmer = client.get(
        f"/api/v1/milk-collections?farmer_id={other.id}", headers=admin_headers
    ).json()
    assert by_farmer["total"] == 6

    filtered = client.get(
        f"/api/v1/milk-collections?date_from={today.isoformat()}&date_to={today.isoformat()}",
        headers=admin_headers,
    ).json()
    assert all(item["collection_date"] == today.isoformat() for item in filtered["items"])


def test_farmer_statement_and_payment(client, admin_headers, farmer, catalog):
    today = dt.date.today().isoformat()
    client.post(
        "/api/v1/milk-collections",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "collection_date": today,
            "shift": "morning",
            "quantity_liters": "100",
        },
    )
    balance = client.get(f"/api/v1/farmers/{farmer.id}/balance", headers=admin_headers).json()
    assert Decimal(balance["balance_payable"]) == Decimal("4200.00")

    overpay = client.post(
        f"/api/v1/farmers/{farmer.id}/payments",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "amount": "5000.00",
            "payment_date": today,
            "method": "bank_transfer",
        },
    )
    assert overpay.status_code == 409

    paid = client.post(
        f"/api/v1/farmers/{farmer.id}/payments",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "amount": "2000.00",
            "payment_date": today,
            "method": "bank_transfer",
            "reference": "NEFT-1",
        },
    )
    assert paid.status_code == 201

    balance = client.get(f"/api/v1/farmers/{farmer.id}/balance", headers=admin_headers).json()
    assert Decimal(balance["balance_payable"]) == Decimal("2200.00")

    statement = client.get(f"/api/v1/farmers/{farmer.id}/statement", headers=admin_headers).json()
    kinds = [line["kind"] for line in statement["lines"]]
    assert kinds[0] == "opening"
    assert "milk" in kinds and "payment" in kinds
    assert Decimal(statement["closing_balance"]) == Decimal("2200.00")


def test_farmer_lifecycle_and_duplicate_code(client, admin_headers):
    created = client.post(
        "/api/v1/farmers",
        headers=admin_headers,
        json={"name": "New Farmer", "village": "Somewhere", "default_rate_per_liter": "41.00"},
    )
    assert created.status_code == 201
    farmer = created.json()
    assert farmer["code"] == "F-0001"

    duplicate = client.post(
        "/api/v1/farmers",
        headers=admin_headers,
        json={"name": "Clash", "code": "F-0001"},
    )
    assert duplicate.status_code == 409

    updated = client.patch(
        f"/api/v1/farmers/{farmer['id']}", headers=admin_headers, json={"village": "Elsewhere"}
    )
    assert updated.json()["village"] == "Elsewhere"

    assert client.delete(f"/api/v1/farmers/{farmer['id']}", headers=admin_headers).status_code == 200
    assert (
        client.get(f"/api/v1/farmers/{farmer['id']}", headers=admin_headers).json()["is_active"]
        is False
    )


def test_collection_against_inactive_farmer_is_rejected(client, db, admin_headers, farmer):
    farmer.is_active = False
    db.commit()
    response = client.post(
        "/api/v1/milk-collections",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "collection_date": dt.date.today().isoformat(),
            "shift": "morning",
            "quantity_liters": "10",
        },
    )
    assert response.status_code == 422
