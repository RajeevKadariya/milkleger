"""Dashboard accuracy, reports, CSV exports and the audit trail."""
from __future__ import annotations

import csv
import datetime as dt
import io
from decimal import Decimal

from tests.conftest import receive

TODAY = dt.date.today()


def _seed_activity(client, headers, customer, catalog, expense_categories):
    """One purchase, one batch, one cash sale and one expense."""
    receive(client, headers, catalog["raw"].id, "100", "40.00")
    client.post(
        "/api/v1/production-batches",
        headers=headers,
        json={
            "production_date": TODAY.isoformat(),
            "output_product_id": catalog["paneer"].id,
            "output_quantity": "10",
            "inputs": [{"product_id": catalog["raw"].id, "quantity": "80"}],
            "waste_quantity": "5",
            "overhead_cost": "200.00",
        },
    )
    client.post(
        "/api/v1/sales",
        headers=headers,
        json={
            "customer_id": customer.id,
            "sale_date": TODAY.isoformat(),
            "sale_type": "cash",
            "items": [{"product_id": catalog["paneer"].id, "quantity": "5"}],
        },
    )
    client.post(
        "/api/v1/expenses",
        headers=headers,
        json={
            "category_id": expense_categories["Electricity"].id,
            "expense_date": TODAY.isoformat(),
            "amount": "500.00",
            "description": "Power",
        },
    )


def test_dashboard_shape_and_numbers(
    client, admin_headers, customer, catalog, expense_categories
):
    _seed_activity(client, admin_headers, customer, catalog, expense_categories)

    dashboard = client.get("/api/v1/dashboard", headers=admin_headers).json()
    assert dashboard["as_of"] == TODAY.isoformat()
    assert set(dashboard) >= {
        "today",
        "month",
        "outstanding",
        "inventory",
        "profit",
        "trend",
        "top_products",
        "low_stock",
        "top_debtors",
        "payables",
    }

    assert Decimal(dashboard["today"]["sales_total"]) == Decimal("2000.00")
    # 80 L raw at 40 = 3200 + 200 overhead = 3400 for 10 kg => 340/kg
    assert Decimal(dashboard["today"]["cost_of_goods"]) == Decimal("1700.00")
    assert Decimal(dashboard["today"]["gross_profit"]) == Decimal("300.00")
    assert Decimal(dashboard["today"]["expenses_total"]) == Decimal("500.00")
    assert Decimal(dashboard["today"]["net_profit"]) == Decimal("-200.00")
    assert Decimal(dashboard["inventory"]["stock_value"]) == Decimal("2500.00")
    assert len(dashboard["trend"]) == 14
    assert dashboard["trend"][-1]["date"] == TODAY.isoformat()
    assert dashboard["top_products"][0]["name"] == "Paneer"


def test_report_summary_and_profit_match_postings(
    client, admin_headers, customer, catalog, expense_categories, farmer
):
    client.post(
        "/api/v1/milk-collections",
        headers=admin_headers,
        json={
            "farmer_id": farmer.id,
            "collection_date": TODAY.isoformat(),
            "shift": "morning",
            "quantity_liters": "50",
        },
    )
    _seed_activity(client, admin_headers, customer, catalog, expense_categories)

    summary = client.get("/api/v1/reports/summary", headers=admin_headers).json()
    assert Decimal(summary["milk_liters"]) == Decimal("50.000")
    assert Decimal(summary["milk_cost"]) == Decimal("2100.00")
    assert summary["production_batches"] == 1
    assert Decimal(summary["production_output"]) == Decimal("10.000")
    assert Decimal(summary["sales_total"]) == Decimal("2000.00")
    assert Decimal(summary["expenses_total"]) == Decimal("500.00")

    # The 50 L collection (50 @ 42.00) blends with the 100 L purchase
    # (100 @ 40.00) into a raw-milk moving average of 40.67 / litre.  Production
    # consumes 80 L of that and adds 200 of overhead: (80 * 40.67 + 200) / 10
    # = 345.36 per kg of paneer, so 5 kg costs 1726.80.
    assert Decimal(summary["sales_cost"]) == Decimal("1726.80")
    assert Decimal(summary["gross_profit"]) == Decimal("273.20")
    assert Decimal(summary["net_profit"]) == Decimal("-226.80")

    profit = client.get("/api/v1/reports/profit", headers=admin_headers).json()
    assert Decimal(profit["revenue"]) == Decimal("2000.00")
    assert Decimal(profit["cost_of_goods"]) == Decimal("1726.80")
    assert Decimal(profit["operating_expenses"]) == Decimal("500.00")
    assert Decimal(profit["gross_margin_percent"]) == Decimal("13.66")
    assert Decimal(profit["net_margin_percent"]) == Decimal("-11.34")


def test_reports_respect_date_range(
    client, admin_headers, customer, catalog, expense_categories
):
    _seed_activity(client, admin_headers, customer, catalog, expense_categories)
    old_range = client.get(
        f"/api/v1/reports/summary?date_from={TODAY - dt.timedelta(days=10)}"
        f"&date_to={TODAY - dt.timedelta(days=5)}",
        headers=admin_headers,
    ).json()
    assert Decimal(old_range["sales_total"]) == Decimal("0.00")

    bad_range = client.get(
        f"/api/v1/reports/summary?date_from={TODAY}&date_to={TODAY - dt.timedelta(days=1)}",
        headers=admin_headers,
    )
    assert bad_range.status_code == 422


def test_collection_report_by_shift(client, admin_headers, farmer):
    today = TODAY.isoformat()
    for shift, liters in (("morning", "20"), ("evening", "15")):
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
    rows = client.get("/api/v1/reports/collections", headers=admin_headers).json()
    assert len(rows) == 1
    assert Decimal(rows[0]["morning_liters"]) == Decimal("20.000")
    assert Decimal(rows[0]["evening_liters"]) == Decimal("15.000")
    assert Decimal(rows[0]["total_liters"]) == Decimal("35.000")


def test_production_and_expense_reports(
    client, admin_headers, catalog, expense_categories
):
    receive(client, admin_headers, catalog["raw"].id, "100", "40.00")
    client.post(
        "/api/v1/production-batches",
        headers=admin_headers,
        json={
            "production_date": TODAY.isoformat(),
            "output_product_id": catalog["paneer"].id,
            "output_quantity": "10",
            "inputs": [{"product_id": catalog["raw"].id, "quantity": "80"}],
            "waste_quantity": "5",
            "overhead_cost": "200.00",
        },
    )
    production = client.get("/api/v1/reports/production", headers=admin_headers).json()
    assert len(production) == 1
    assert Decimal(production[0]["input_quantity"]) == Decimal("80.000")
    assert Decimal(production[0]["output_quantity"]) == Decimal("10.000")
    assert Decimal(production[0]["waste_quantity"]) == Decimal("5.000")
    assert Decimal(production[0]["cost"]) == Decimal("3400.00")

    client.post(
        "/api/v1/expenses",
        headers=admin_headers,
        json={
            "category_id": expense_categories["Transport"].id,
            "expense_date": TODAY.isoformat(),
            "amount": "250.00",
            "description": "Route fuel",
        },
    )
    expenses = client.get("/api/v1/reports/expenses", headers=admin_headers).json()
    assert expenses[0]["category_name"] == "Transport"
    assert Decimal(expenses[0]["amount"]) == Decimal("250.00")


def test_csv_exports_are_valid(client, admin_headers, customer, catalog, expense_categories):
    _seed_activity(client, admin_headers, customer, catalog, expense_categories)

    for path, expected_header in (
        ("/api/v1/reports/export/collections.csv", "Date"),
        ("/api/v1/reports/export/sales.csv", "Total"),
        ("/api/v1/reports/export/products.csv", "Revenue"),
        ("/api/v1/reports/export/expenses.csv", "Category"),
        ("/api/v1/reports/export/production.csv", "Output quantity"),
        ("/api/v1/reports/export/inventory-movements.csv", "Balance"),
    ):
        response = client.get(path, headers=admin_headers)
        assert response.status_code == 200, path
        assert response.headers["content-type"].startswith("text/csv")
        assert "attachment; filename=" in response.headers["content-disposition"]
        rows = list(csv.reader(io.StringIO(response.text)))
        assert expected_header in rows[0], (path, rows[0])
        assert len(rows) >= 1

    products_csv = client.get(
        "/api/v1/reports/export/products.csv", headers=admin_headers
    ).text
    assert "PANEER-K" in products_csv


def test_audit_trail_records_financial_operations(
    client, admin_headers, customer, catalog, expense_categories
):
    _seed_activity(client, admin_headers, customer, catalog, expense_categories)

    logs = client.get("/api/v1/audit-logs?page_size=100", headers=admin_headers).json()
    actions = {row["action"] for row in logs["items"]}
    assert {
        "sale.create",
        "production.complete",
        "expense.create",
        "inventory.adjust",
        "auth.login",
    } <= actions

    sale_log = next(row for row in logs["items"] if row["action"] == "sale.create")
    assert sale_log["actor_email"] == "admin@milkleger.app"
    assert sale_log["entity_type"] == "sale"
    assert sale_log["changes"]["total"] == "2000.00"

    filtered = client.get("/api/v1/audit-logs?action=sale.create", headers=admin_headers).json()
    assert all(row["action"] == "sale.create" for row in filtered["items"])

    searched = client.get("/api/v1/audit-logs?q=invoice", headers=admin_headers).json()
    assert searched["total"] >= 1

    actions_list = client.get("/api/v1/audit-logs/actions", headers=admin_headers).json()
    assert "sale.create" in actions_list


def test_audit_log_is_append_only(client, admin_headers, customer, catalog):
    """Reversals add entries; nothing is ever removed."""
    receive(client, admin_headers, catalog["milk"].id, "50", "42.00")
    sale = client.post(
        "/api/v1/sales",
        headers=admin_headers,
        json={
            "customer_id": customer.id,
            "sale_date": TODAY.isoformat(),
            "sale_type": "cash",
            "items": [{"product_id": catalog["milk"].id, "quantity": "5"}],
        },
    ).json()
    before = client.get("/api/v1/audit-logs?page_size=100", headers=admin_headers).json()["total"]
    client.post(
        f"/api/v1/sales/{sale['id']}/reverse",
        headers=admin_headers,
        json={"reason": "test"},
    )
    after = client.get("/api/v1/audit-logs?page_size=100", headers=admin_headers).json()
    assert after["total"] == before + 1
    assert after["items"][0]["action"] == "sale.reverse"


def test_settings_defaults_and_update(client, admin_headers, staff_headers):
    settings = client.get("/api/v1/settings", headers=admin_headers).json()
    keys = {row["key"] for row in settings}
    assert {"business_name", "currency", "raw_milk_product_sku"} <= keys

    forbidden = client.put(
        "/api/v1/settings/currency", headers=staff_headers, json={"value": "USD"}
    )
    assert forbidden.status_code == 403

    updated = client.put(
        "/api/v1/settings/currency", headers=admin_headers, json={"value": "USD"}
    )
    assert updated.status_code == 200
    assert updated.json()["value"] == "USD"

    refreshed = {
        row["key"]: row["value"]
        for row in client.get("/api/v1/settings", headers=admin_headers).json()
    }
    assert refreshed["currency"] == "USD"

    logs = client.get("/api/v1/audit-logs?action=setting.update", headers=admin_headers).json()
    assert logs["total"] == 1
