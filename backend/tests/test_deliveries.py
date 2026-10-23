"""Daily delivery register: pre-fill, confirmation, corrections and audit."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal

from sqlalchemy import select

from app.models.audit import AuditLog
from app.models.customer import Customer
from app.models.delivery import CustomerDeliveryProfile
from app.models.enums import Shift


def _today() -> str:
    return dt.date.today().isoformat()


def _tomorrow() -> str:
    return (dt.date.today() + dt.timedelta(days=1)).isoformat()


def make_customer(db, code: str, name: str, *, active: bool = True, walk_in: bool = False):
    customer = Customer(
        code=code,
        name=name,
        phone="9000000000",
        credit_limit=Decimal("0.00"),
        is_active=active,
        is_walk_in=walk_in,
    )
    db.add(customer)
    db.commit()
    return customer


def make_profile(
    db,
    customer,
    product,
    *,
    quantity: str = "2.000",
    shift: Shift = Shift.MORNING,
    active: bool = True,
):
    profile = CustomerDeliveryProfile(
        customer_id=customer.id,
        product_id=product.id,
        shift=shift,
        default_quantity=Decimal(quantity),
        is_active=active,
    )
    db.add(profile)
    db.commit()
    return profile


def confirm(client, headers, items, *, date: str | None = None, shift: str = "morning"):
    return client.post(
        "/api/v1/daily-deliveries",
        headers=headers,
        json={"delivery_date": date or _today(), "shift": shift, "items": items},
    )


def preview(client, headers, *, date: str | None = None, shift: str = "morning"):
    return client.get(
        "/api/v1/daily-deliveries/preview",
        headers=headers,
        params={"delivery_date": date or _today(), "shift": shift},
    )


# --------------------------------------------------------------------------- #
# Pre-fill
# --------------------------------------------------------------------------- #
def test_preview_prefills_active_morning_profiles_with_prices(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    bob = make_customer(db, "C-1002", "Bob")
    gone = make_customer(db, "C-1003", "Inactive Customer", active=False)

    make_profile(db, ana, catalog["milk"], quantity="2.000")
    make_profile(db, bob, catalog["milk"], quantity="1.500")
    # These must never leak into the morning register.
    make_profile(db, gone, catalog["milk"], quantity="9.000")
    make_profile(db, ana, catalog["milk"], quantity="7.000", shift=Shift.EVENING)

    response = preview(client, staff_headers)
    assert response.status_code == 200, response.text
    body = response.json()

    assert body["saved_register"] is None
    assert [(r["customer_name"], r["quantity"]) for r in body["rows"]] == [
        ("Ana", "2.000"),
        ("Bob", "1.500"),
    ]
    assert body["rows"][0]["usual_quantity"] == "2.000"
    assert body["rows"][0]["unit_price"] == "64.00"
    assert body["rows"][0]["amount"] == "128.00"


def test_preview_supports_decimal_quantities(client, staff_headers, db, catalog):
    customer = make_customer(db, "C-1001", "Half Litre")
    make_profile(db, customer, catalog["milk"], quantity="0.500")

    body = preview(client, staff_headers).json()
    assert body["rows"][0]["quantity"] == "0.500"
    assert body["rows"][0]["amount"] == "32.00"


def test_preview_defaults_to_today(client, staff_headers, db, catalog):
    customer = make_customer(db, "C-1001", "Ana")
    make_profile(db, customer, catalog["milk"])

    response = client.get(
        "/api/v1/daily-deliveries/preview",
        headers=staff_headers,
        params={"shift": "morning"},
    )
    assert response.status_code == 200
    assert response.json()["delivery_date"] == _today()


# --------------------------------------------------------------------------- #
# Confirmation
# --------------------------------------------------------------------------- #
def test_confirm_creates_register_and_preserves_decimal_totals(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    bob = make_customer(db, "C-1002", "Bob")
    make_profile(db, ana, catalog["milk"], quantity="2.000")
    make_profile(db, bob, catalog["milk"], quantity="1.500")

    response = confirm(
        client,
        staff_headers,
        [
            {"customer_id": ana.id, "quantity": "2.000"},
            {"customer_id": bob.id, "quantity": "1.500"},
        ],
    )
    assert response.status_code == 201, response.text
    body = response.json()

    assert body["total_quantity"] == "3.500"
    assert body["total_amount"] == "224.00"
    assert body["item_count"] == 2
    assert body["confirmed_by_name"] == "Test Staff"
    assert body["confirmed_at"] is not None
    assert body["correction_count"] == 0
    assert {i["customer_name"]: i["amount"] for i in body["items"]} == {
        "Ana": "128.00",
        "Bob": "96.00",
    }

    preview_body = preview(client, staff_headers).json()
    assert preview_body["saved_register"]["id"] == body["id"]
    assert len(preview_body["rows"]) == 2


def test_confirm_snapshots_price_and_usual_quantity(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    profile = make_profile(db, ana, catalog["milk"], quantity="2.000")

    register = confirm(
        client, staff_headers, [{"customer_id": ana.id, "quantity": "3.000"}]
    ).json()

    # Both the price and the usual quantity are frozen on the item.
    catalog["milk"].unit_price = Decimal("70.00")
    profile.default_quantity = Decimal("5.000")
    db.commit()

    again = preview(client, staff_headers).json()
    assert again["saved_register"]["items"][0]["unit_price"] == "64.00"
    assert again["saved_register"]["items"][0]["usual_quantity"] == "2.000"
    assert again["saved_register"]["items"][0]["quantity"] == "3.000"
    # ... while the live profile now advertises the new usual quantity.
    profiles = client.get("/api/v1/delivery-profiles", headers=staff_headers).json()
    assert profiles[0]["default_quantity"] == "5.000"
    assert register["total_amount"] == "192.00"


def test_confirm_rejects_duplicate_date_and_shift(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"])
    payload = [{"customer_id": ana.id, "quantity": "2.000"}]

    assert confirm(client, staff_headers, payload).status_code == 201
    second = confirm(client, staff_headers, payload)
    assert second.status_code == 409
    assert "already exists" in second.json()["detail"]


def test_confirm_allows_the_same_date_other_shift(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"], quantity="2.000", shift=Shift.MORNING)
    make_profile(db, ana, catalog["milk"], quantity="1.000", shift=Shift.EVENING)
    payload = [{"customer_id": ana.id, "quantity": "2.000"}]

    assert confirm(client, staff_headers, payload, shift="morning").status_code == 201
    assert confirm(client, staff_headers, payload, shift="evening").status_code == 201


def test_confirm_rejects_future_dates(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"])

    response = confirm(
        client,
        staff_headers,
        [{"customer_id": ana.id, "quantity": "2.000"}],
        date=_tomorrow(),
    )
    assert response.status_code == 422
    assert "future" in response.json()["detail"]


def test_temporary_change_does_not_modify_saved_default(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"], quantity="2.000")

    body = confirm(
        client, staff_headers, [{"customer_id": ana.id, "quantity": "3.250"}]
    ).json()
    assert body["items"][0]["quantity"] == "3.250"
    assert body["items"][0]["usual_quantity"] == "2.000"

    profiles = client.get("/api/v1/delivery-profiles", headers=staff_headers).json()
    assert profiles[0]["default_quantity"] == "2.000"


def test_skipped_delivery_is_zero_but_keeps_the_row(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    bob = make_customer(db, "C-1002", "Bob")
    make_profile(db, ana, catalog["milk"], quantity="2.000")
    make_profile(db, bob, catalog["milk"], quantity="1.500")

    body = confirm(
        client,
        staff_headers,
        [
            {"customer_id": ana.id, "quantity": "2.000"},
            {"customer_id": bob.id, "quantity": "1.500", "is_skipped": True},
        ],
    ).json()

    assert body["total_quantity"] == "2.000"
    assert body["total_amount"] == "128.00"
    assert body["item_count"] == 2
    skipped = next(i for i in body["items"] if i["customer_name"] == "Bob")
    assert skipped["is_skipped"] is True
    assert skipped["quantity"] == "0.000"
    assert skipped["amount"] == "0.00"


def test_confirm_rejects_inactive_profile_customer(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    profile = make_profile(db, ana, catalog["milk"])
    client.delete(f"/api/v1/delivery-profiles/{profile.id}", headers=staff_headers)

    body = preview(client, staff_headers).json()
    assert body["rows"] == []

    response = confirm(
        client, staff_headers, [{"customer_id": ana.id, "quantity": "2.000"}]
    )
    assert response.status_code == 422
    assert "active regular customers" in response.json()["detail"]


def test_readding_a_removed_customer_reactivates_the_saved_profile(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    profile = make_profile(db, ana, catalog["milk"], quantity="2.000")
    assert (
        client.delete(
            f"/api/v1/delivery-profiles/{profile.id}", headers=staff_headers
        ).status_code
        == 200
    )

    response = client.post(
        "/api/v1/delivery-profiles",
        headers=staff_headers,
        json={
            "customer_id": ana.id,
            "shift": "morning",
            "product_id": catalog["milk"].id,
            "default_quantity": "4.500",
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["id"] == profile.id  # the same row, not a duplicate
    assert body["is_active"] is True
    assert body["default_quantity"] == "4.500"

    # It is back in the pre-fill with the new quantity.
    rows = preview(client, staff_headers).json()["rows"]
    assert len(rows) == 1
    assert rows[0]["usual_quantity"] == "4.500"

    # The restoration is auditable, including the quantity it previously had.
    entry = db.scalar(
        select(AuditLog)
        .where(AuditLog.action == "delivery_profile.create")
        .order_by(AuditLog.id.desc())
    )
    assert entry is not None
    assert entry.changes["reactivated"] is True
    assert entry.changes["previous_default_quantity"] == "2.000"


def test_confirm_rejects_duplicate_customers(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"])

    response = confirm(
        client,
        staff_headers,
        [
            {"customer_id": ana.id, "quantity": "2.000"},
            {"customer_id": ana.id, "quantity": "1.000"},
        ],
    )
    assert response.status_code == 422
    assert "once" in response.json()["detail"]


# --------------------------------------------------------------------------- #
# Profiles: permanent changes
# --------------------------------------------------------------------------- #
def test_permanent_quantity_change_updates_profile_and_next_preview(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    profile = make_profile(db, ana, catalog["milk"], quantity="2.000")

    response = client.patch(
        f"/api/v1/delivery-profiles/{profile.id}",
        headers=staff_headers,
        json={"default_quantity": "4.500"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["default_quantity"] == "4.500"

    body = preview(client, staff_headers).json()
    assert body["rows"][0]["usual_quantity"] == "4.500"
    assert body["rows"][0]["quantity"] == "4.500"

    entry = db.scalar(
        select(AuditLog).where(AuditLog.action == "delivery_profile.update")
    )
    assert entry is not None
    assert entry.changes["after"]["default_quantity"] == "4.500"


def test_duplicate_profile_is_rejected(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    payload = {
        "customer_id": ana.id,
        "shift": "morning",
        "product_id": catalog["milk"].id,
        "default_quantity": "2.000",
    }
    assert client.post(
        "/api/v1/delivery-profiles", headers=staff_headers, json=payload
    ).status_code == 201
    second = client.post(
        "/api/v1/delivery-profiles", headers=staff_headers, json=payload
    )
    assert second.status_code == 409


def test_walk_in_customer_cannot_be_a_regular(client, staff_headers, db, catalog, walk_in_customer):
    response = client.post(
        "/api/v1/delivery-profiles",
        headers=staff_headers,
        json={
            "customer_id": walk_in_customer.id,
            "shift": "morning",
            "product_id": catalog["milk"].id,
            "default_quantity": "1.000",
        },
    )
    assert response.status_code == 422
    assert "walk-in" in response.json()["detail"]


# --------------------------------------------------------------------------- #
# Corrections
# --------------------------------------------------------------------------- #
def _confirmed_register(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    bob = make_customer(db, "C-1002", "Bob")
    make_profile(db, ana, catalog["milk"], quantity="2.000")
    make_profile(db, bob, catalog["milk"], quantity="1.500")
    body = confirm(
        client,
        staff_headers,
        [
            {"customer_id": ana.id, "quantity": "2.000"},
            {"customer_id": bob.id, "quantity": "1.500"},
        ],
    ).json()
    return ana, bob, body


def test_staff_cannot_correct_but_admin_can_with_audit_trail(
    client, staff_headers, admin_headers, db, catalog
):
    ana, bob, register = _confirmed_register(client, staff_headers, db, catalog)

    staff_attempt = client.patch(
        f"/api/v1/daily-deliveries/{register['id']}",
        headers=staff_headers,
        json={
            "reason": "wrong quantity",
            "items": [{"customer_id": ana.id, "quantity": "2.000"}],
        },
    )
    assert staff_attempt.status_code == 403

    missing_reason = client.patch(
        f"/api/v1/daily-deliveries/{register['id']}",
        headers=admin_headers,
        json={"items": [{"customer_id": ana.id, "quantity": "3.000"}]},
    )
    assert missing_reason.status_code == 422

    response = client.patch(
        f"/api/v1/daily-deliveries/{register['id']}",
        headers=admin_headers,
        json={
            "reason": "Ana took an extra litre; Bob skipped",
            "items": [
                {"customer_id": ana.id, "quantity": "3.000"},
                {"customer_id": bob.id, "quantity": "1.500", "is_skipped": True},
            ],
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["total_quantity"] == "3.000"
    assert body["total_amount"] == "192.00"
    assert body["correction_count"] == 1
    assert body["last_correction_reason"] == "Ana took an extra litre; Bob skipped"
    assert body["last_corrected_by_name"] == "Test Admin"
    assert body["confirmed_by_name"] == "Test Staff"

    entry = db.scalar(select(AuditLog).where(AuditLog.action == "delivery.correct"))
    assert entry is not None
    assert entry.changes["reason"] == "Ana took an extra litre; Bob skipped"
    assert entry.changes["before"]["total_quantity"] == "3.500"
    assert entry.changes["after"]["total_quantity"] == "3.000"


def test_correction_can_add_and_remove_customers(client, staff_headers, admin_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    bob = make_customer(db, "C-1002", "Bob")
    make_profile(db, ana, catalog["milk"], quantity="2.000")
    make_profile(db, bob, catalog["milk"], quantity="1.500")
    register = confirm(
        client, staff_headers, [{"customer_id": ana.id, "quantity": "2.000"}]
    ).json()

    added = client.patch(
        f"/api/v1/daily-deliveries/{register['id']}",
        headers=admin_headers,
        json={
            "reason": "Bob was forgotten",
            "items": [
                {"customer_id": ana.id, "quantity": "2.000"},
                {"customer_id": bob.id, "quantity": "1.500"},
            ],
        },
    )
    assert added.status_code == 200, added.text
    assert added.json()["total_quantity"] == "3.500"

    removed = client.patch(
        f"/api/v1/daily-deliveries/{register['id']}",
        headers=admin_headers,
        json={
            "reason": "Ana cancelled",
            "items": [{"customer_id": bob.id, "quantity": "1.500"}],
        },
    )
    assert removed.status_code == 200, removed.text
    assert removed.json()["item_count"] == 1
    assert [i["customer_name"] for i in removed.json()["items"]] == ["Bob"]
    assert removed.json()["total_quantity"] == "1.500"


def test_correction_keeps_original_price_snapshot(client, staff_headers, admin_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"], quantity="2.000")
    register = confirm(
        client, staff_headers, [{"customer_id": ana.id, "quantity": "2.000"}]
    ).json()

    catalog["milk"].unit_price = Decimal("70.00")
    db.commit()

    body = client.patch(
        f"/api/v1/daily-deliveries/{register['id']}",
        headers=admin_headers,
        json={
            "reason": "Quantity correction",
            "items": [{"customer_id": ana.id, "quantity": "2.500"}],
        },
    ).json()
    assert body["items"][0]["unit_price"] == "64.00"
    assert body["total_amount"] == "160.00"


def test_correction_cannot_collide_with_another_register(
    client, staff_headers, admin_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"], quantity="2.000")
    make_profile(db, ana, catalog["milk"], quantity="2.000", shift=Shift.EVENING)
    morning = confirm(
        client, staff_headers, [{"customer_id": ana.id, "quantity": "2.000"}]
    ).json()
    evening = confirm(
        client,
        staff_headers,
        [{"customer_id": ana.id, "quantity": "2.000"}],
        shift="evening",
    ).json()
    assert evening["shift"] == "evening"

    response = client.patch(
        f"/api/v1/daily-deliveries/{morning['id']}",
        headers=admin_headers,
        json={"reason": "wrong shift", "shift": "evening"},
    )
    assert response.status_code == 409


# --------------------------------------------------------------------------- #
# Authorisation / listing
# --------------------------------------------------------------------------- #
def test_preview_requires_authentication(client):
    assert client.get("/api/v1/daily-deliveries/preview").status_code == 401


def test_register_list_and_detail(client, staff_headers, db, catalog):
    ana, _, register = _confirmed_register(client, staff_headers, db, catalog)

    listing = client.get("/api/v1/daily-deliveries", headers=staff_headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    assert listing.json()["items"][0]["id"] == register["id"]

    detail = client.get(
        f"/api/v1/daily-deliveries/{register['id']}", headers=staff_headers
    )
    assert detail.status_code == 200
    assert detail.json()["items"][0]["customer_name"] == "Ana"

    missing = client.get("/api/v1/daily-deliveries/9999", headers=staff_headers)
    assert missing.status_code == 404


# --------------------------------------------------------------------------- #
# Several products per customer
# --------------------------------------------------------------------------- #
def test_preview_lists_multiple_products_for_one_customer(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"], quantity="2.000")
    make_profile(db, ana, catalog["curd"], quantity="1.000")
    make_profile(db, ana, catalog["milk"], quantity="7.000", shift=Shift.EVENING)

    body = preview(client, staff_headers).json()

    assert [
        (row["customer_name"], row["product_name"], row["product_unit"], row["quantity"])
        for row in body["rows"]
    ] == [
        ("Ana", "Curd", "kilogram", "1.000"),
        ("Ana", "Full Cream Milk", "liter", "2.000"),
    ]
    assert body["rows"][0]["unit_price"] == "95.00"
    assert body["rows"][1]["amount"] == "128.00"


def test_confirm_multiple_products_and_totals_by_unit(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    milk = make_profile(db, ana, catalog["milk"], quantity="2.000")
    curd = make_profile(db, ana, catalog["curd"], quantity="0.500")

    response = confirm(
        client,
        staff_headers,
        [
            {
                "customer_id": ana.id,
                "profile_id": milk.id,
                "product_id": catalog["milk"].id,
                "quantity": "2.000",
            },
            {
                "customer_id": ana.id,
                "profile_id": curd.id,
                "product_id": catalog["curd"].id,
                "quantity": "0.500",
            },
        ],
    )
    assert response.status_code == 201, response.text
    body = response.json()

    assert body["item_count"] == 2
    assert body["customer_count"] == 1
    assert body["total_quantity"] == "2.500"
    assert body["total_amount"] == "175.50"
    assert body["totals_by_unit"] == [
        {"unit": "liter", "quantity": "2.000"},
        {"unit": "kilogram", "quantity": "0.500"},
    ]
    assert {
        (item["product_name"], item["product_unit"], item["profile_id"])
        for item in body["items"]
    } == {("Full Cream Milk", "liter", milk.id), ("Curd", "kilogram", curd.id)}

    saved = preview(client, staff_headers).json()["saved_register"]
    assert [(item["product_name"], item["quantity"]) for item in saved["items"]] == [
        ("Curd", "0.500"),
        ("Full Cream Milk", "2.000"),
    ]


def test_confirm_one_off_extra_product(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    milk = make_profile(db, ana, catalog["milk"], quantity="2.000")

    response = confirm(
        client,
        staff_headers,
        [
            {
                "customer_id": ana.id,
                "profile_id": milk.id,
                "quantity": "2.000",
            },
            {
                "customer_id": ana.id,
                "product_id": catalog["paneer"].id,
                "quantity": "0.500",
            },
        ],
    )
    assert response.status_code == 201, response.text
    body = response.json()

    extra = next(item for item in body["items"] if item["product_name"] == "Paneer")
    assert extra["profile_id"] is None
    assert extra["product_unit"] == "kilogram"
    assert extra["usual_quantity"] == "0.500"
    assert extra["amount"] == "200.00"
    assert body["total_amount"] == "328.00"
    assert body["customer_count"] == 1
    assert body["totals_by_unit"] == [
        {"unit": "liter", "quantity": "2.000"},
        {"unit": "kilogram", "quantity": "0.500"},
    ]

    # The extra survives as part of the frozen history, not as a profile.
    saved = preview(client, staff_headers).json()["saved_register"]
    assert any(
        item["product_name"] == "Paneer" and item["profile_id"] is None
        for item in saved["items"]
    )


def test_extra_product_requires_a_regular_customer(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")

    response = confirm(
        client,
        staff_headers,
        [{"customer_id": ana.id, "product_id": catalog["curd"].id, "quantity": "1.000"}],
    )
    assert response.status_code == 422
    assert "active regular customers" in response.json()["detail"]


def test_extra_product_cannot_be_skipped(client, staff_headers, db, catalog):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"], quantity="2.000")

    response = confirm(
        client,
        staff_headers,
        [
            {"customer_id": ana.id, "quantity": "2.000"},
            {
                "customer_id": ana.id,
                "product_id": catalog["paneer"].id,
                "quantity": "0.500",
                "is_skipped": True,
            },
        ],
    )
    assert response.status_code == 422
    assert "cannot be skipped" in response.json()["detail"]


def test_confirm_rejects_the_same_product_twice_for_one_customer(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"], quantity="2.000")

    response = confirm(
        client,
        staff_headers,
        [
            {"customer_id": ana.id, "product_id": catalog["milk"].id, "quantity": "2.000"},
            {"customer_id": ana.id, "product_id": catalog["milk"].id, "quantity": "1.000"},
        ],
    )
    assert response.status_code == 422
    assert "once per product" in response.json()["detail"]


def test_profile_allows_a_second_product_in_the_same_shift(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    payload = {
        "customer_id": ana.id,
        "shift": "morning",
        "product_id": catalog["milk"].id,
        "default_quantity": "2.000",
    }
    assert (
        client.post("/api/v1/delivery-profiles", headers=staff_headers, json=payload).status_code
        == 201
    )

    second = client.post(
        "/api/v1/delivery-profiles",
        headers=staff_headers,
        json={**payload, "product_id": catalog["curd"].id, "default_quantity": "1.000"},
    )
    assert second.status_code == 201, second.text
    assert second.json()["product_name"] == "Curd"

    duplicate = client.post("/api/v1/delivery-profiles", headers=staff_headers, json=payload)
    assert duplicate.status_code == 409
    assert "Full Cream Milk" in duplicate.json()["detail"]

    profiles = client.get("/api/v1/delivery-profiles", headers=staff_headers).json()
    assert [(p["product_name"], p["default_quantity"]) for p in profiles] == [
        ("Curd", "1.000"),
        ("Full Cream Milk", "2.000"),
    ]


def test_update_profile_cannot_collide_with_the_same_product(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"], quantity="2.000")
    curd = make_profile(db, ana, catalog["curd"], quantity="1.000")

    response = client.patch(
        f"/api/v1/delivery-profiles/{curd.id}",
        headers=staff_headers,
        json={"product_id": catalog["milk"].id},
    )
    assert response.status_code == 409
    assert "Full Cream Milk" in response.json()["detail"]


def test_correction_can_add_and_remove_a_one_off_product(
    client, staff_headers, admin_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")
    make_profile(db, ana, catalog["milk"], quantity="2.000")
    register = confirm(
        client, staff_headers, [{"customer_id": ana.id, "quantity": "2.000"}]
    ).json()

    added = client.patch(
        f"/api/v1/daily-deliveries/{register['id']}",
        headers=admin_headers,
        json={
            "reason": "Ana also took paneer",
            "items": [
                {
                    "customer_id": ana.id,
                    "product_id": catalog["milk"].id,
                    "quantity": "2.000",
                },
                {
                    "customer_id": ana.id,
                    "product_id": catalog["paneer"].id,
                    "quantity": "0.500",
                },
            ],
        },
    )
    assert added.status_code == 200, added.text
    assert added.json()["item_count"] == 2
    assert added.json()["total_amount"] == "328.00"
    assert any(item["profile_id"] is None for item in added.json()["items"])

    removed = client.patch(
        f"/api/v1/daily-deliveries/{register['id']}",
        headers=admin_headers,
        json={
            "reason": "Paneer was returned",
            "items": [
                {
                    "customer_id": ana.id,
                    "product_id": catalog["milk"].id,
                    "quantity": "2.000",
                }
            ],
        },
    )
    assert removed.status_code == 200, removed.text
    assert removed.json()["item_count"] == 1
    assert removed.json()["total_amount"] == "128.00"
    assert [item["product_name"] for item in removed.json()["items"]] == [
        "Full Cream Milk"
    ]

    entry = db.scalar(
        select(AuditLog)
        .where(AuditLog.action == "delivery.correct")
        .order_by(AuditLog.id.desc())
    )
    assert entry.changes["after"]["items"] == {f"{ana.id}:{catalog['milk'].id}": "2.000"}



def test_profile_rejects_a_product_that_is_not_for_sale(
    client, staff_headers, db, catalog
):
    ana = make_customer(db, "C-1001", "Ana")

    response = client.post(
        "/api/v1/delivery-profiles",
        headers=staff_headers,
        json={
            "customer_id": ana.id,
            "shift": "morning",
            "product_id": catalog["raw"].id,
            "default_quantity": "1.000",
        },
    )
    assert response.status_code == 422
    assert "not available for sale" in response.json()["detail"]
