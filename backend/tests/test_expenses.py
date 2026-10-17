"""Expense tracking, attachments and reversals."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

TODAY = dt.date.today()


def test_create_and_list_expense(client, admin_headers, expense_categories):
    response = client.post(
        "/api/v1/expenses",
        headers=admin_headers,
        json={
            "category_id": expense_categories["Electricity"].id,
            "expense_date": TODAY.isoformat(),
            "amount": "2500.75",
            "description": "October power bill",
            "vendor": "State Electricity Board",
            "payment_method": "bank_transfer",
        },
    )
    assert response.status_code == 201, response.text
    expense = response.json()
    assert expense["category_name"] == "Electricity"
    assert Decimal(expense["amount"]) == Decimal("2500.75")

    listing = client.get("/api/v1/expenses", headers=admin_headers).json()
    assert listing["total"] == 1
    assert listing["items"][0]["description"] == "October power bill"

    by_category = client.get(
        f"/api/v1/expenses?category_id={expense_categories['Electricity'].id}",
        headers=admin_headers,
    ).json()
    assert by_category["total"] == 1

    other = client.get(
        f"/api/v1/expenses?category_id={expense_categories['Transport'].id}",
        headers=admin_headers,
    ).json()
    assert other["total"] == 0

    searched = client.get("/api/v1/expenses?q=power", headers=admin_headers).json()
    assert searched["total"] == 1
    assert client.get("/api/v1/expenses?q=nomatch", headers=admin_headers).json()["total"] == 0


def test_expense_validation(client, admin_headers, expense_categories):
    zero = client.post(
        "/api/v1/expenses",
        headers=admin_headers,
        json={
            "category_id": expense_categories["Transport"].id,
            "expense_date": TODAY.isoformat(),
            "amount": "0",
            "description": "Nothing",
        },
    )
    assert zero.status_code == 422

    bad_category = client.post(
        "/api/v1/expenses",
        headers=admin_headers,
        json={
            "category_id": 999,
            "expense_date": TODAY.isoformat(),
            "amount": "10",
            "description": "Ghost",
        },
    )
    assert bad_category.status_code == 404

    short = client.post(
        "/api/v1/expenses",
        headers=admin_headers,
        json={
            "category_id": expense_categories["Transport"].id,
            "expense_date": TODAY.isoformat(),
            "amount": "10",
            "description": "x",
        },
    )
    assert short.status_code == 422


def test_update_expense(client, admin_headers, expense_categories):
    expense = client.post(
        "/api/v1/expenses",
        headers=admin_headers,
        json={
            "category_id": expense_categories["Transport"].id,
            "expense_date": TODAY.isoformat(),
            "amount": "500.00",
            "description": "Fuel",
        },
    ).json()

    updated = client.patch(
        f"/api/v1/expenses/{expense['id']}",
        headers=admin_headers,
        json={"amount": "650.00", "description": "Fuel (corrected)"},
    )
    assert updated.status_code == 200
    assert Decimal(updated.json()["amount"]) == Decimal("650.00")
    assert updated.json()["description"] == "Fuel (corrected)"


def test_reverse_expense_admin_only(client, admin_headers, staff_headers, expense_categories):
    expense = client.post(
        "/api/v1/expenses",
        headers=staff_headers,
        json={
            "category_id": expense_categories["Transport"].id,
            "expense_date": TODAY.isoformat(),
            "amount": "500.00",
            "description": "Fuel",
        },
    ).json()

    assert (
        client.post(
            f"/api/v1/expenses/{expense['id']}/reverse",
            headers=staff_headers,
            json={"reason": "nope"},
        ).status_code
        == 403
    )

    reversed_response = client.post(
        f"/api/v1/expenses/{expense['id']}/reverse",
        headers=admin_headers,
        json={"reason": "duplicate entry"},
    )
    assert reversed_response.status_code == 200
    assert reversed_response.json()["is_reversed"] is True

    # excluded from the default listing but still retrievable
    assert client.get("/api/v1/expenses", headers=admin_headers).json()["total"] == 0
    included = client.get("/api/v1/expenses?include_reversed=true", headers=admin_headers).json()
    assert included["total"] == 1

    edit_blocked = client.patch(
        f"/api/v1/expenses/{expense['id']}", headers=admin_headers, json={"amount": "1"}
    )
    assert edit_blocked.status_code == 409

    assert (
        client.post(
            f"/api/v1/expenses/{expense['id']}/reverse",
            headers=admin_headers,
            json={"reason": "again"},
        ).status_code
        == 409
    )


def test_attachment_roundtrip(client, admin_headers, expense_categories):
    expense = client.post(
        "/api/v1/expenses",
        headers=admin_headers,
        json={
            "category_id": expense_categories["Electricity"].id,
            "expense_date": TODAY.isoformat(),
            "amount": "100.00",
            "description": "With receipt",
        },
    ).json()

    assert client.get(f"/api/v1/expenses/{expense['id']}/attachment", headers=admin_headers).status_code == 404

    upload = client.post(
        f"/api/v1/expenses/{expense['id']}/attachment",
        headers=admin_headers,
        files={"file": ("receipt.pdf", b"%PDF-1.4 fake invoice", "application/pdf")},
    )
    assert upload.status_code == 200, upload.text
    assert upload.json()["attachment_name"] == "receipt.pdf"

    download = client.get(f"/api/v1/expenses/{expense['id']}/attachment", headers=admin_headers)
    assert download.status_code == 200
    assert download.content.startswith(b"%PDF")

    rejected = client.post(
        f"/api/v1/expenses/{expense['id']}/attachment",
        headers=admin_headers,
        files={"file": ("malware.exe", b"MZ", "application/octet-stream")},
    )
    assert rejected.status_code == 422

    empty = client.post(
        f"/api/v1/expenses/{expense['id']}/attachment",
        headers=admin_headers,
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert empty.status_code == 422


def test_categories_admin_only_and_duplicates(client, admin_headers, staff_headers, db):
    from app.models.expense import ExpenseCategory

    created = client.post(
        "/api/v1/expenses/categories",
        headers=admin_headers,
        json={"name": "Packaging", "description": "Pouches and crates"},
    )
    assert created.status_code == 201

    duplicate = client.post(
        "/api/v1/expenses/categories",
        headers=admin_headers,
        json={"name": "packaging"},
    )
    assert duplicate.status_code == 409

    assert (
        client.post(
            "/api/v1/expenses/categories", headers=staff_headers, json={"name": "Staff attempt"}
        ).status_code
        == 403
    )

    db.add(ExpenseCategory(name="Retired", is_active=False))
    db.commit()
    active = client.get("/api/v1/expenses/categories", headers=admin_headers).json()
    assert "Retired" not in [c["name"] for c in active]
    everything = client.get(
        "/api/v1/expenses/categories?include_inactive=true", headers=admin_headers
    ).json()
    assert "Retired" in [c["name"] for c in everything]


def test_inactive_category_cannot_be_used(client, db, admin_headers, expense_categories):
    expense_categories["Transport"].is_active = False
    db.commit()
    response = client.post(
        "/api/v1/expenses",
        headers=admin_headers,
        json={
            "category_id": expense_categories["Transport"].id,
            "expense_date": TODAY.isoformat(),
            "amount": "10.00",
            "description": "Nope",
        },
    )
    assert response.status_code == 422
