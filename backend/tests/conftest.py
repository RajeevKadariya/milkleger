"""Pytest fixtures.

Test isolation strategy
-----------------------
* A throwaway SQLite *file* database is used (not ``:memory:``) so that the
  concurrency tests can open genuinely separate connections.
* ``DATABASE_URL`` is set before the application modules are imported, so the
  whole app stack talks to the test database.
* The schema is dropped and recreated for every test.
"""
from __future__ import annotations

import os
import tempfile
from decimal import Decimal
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="milkleger-tests-"))
_DB_FILE = _TMP / "test.db"

os.environ["DATABASE_URL"] = f"sqlite:///{_DB_FILE}"
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production"
os.environ["ENVIRONMENT"] = "test"
os.environ["UPLOAD_DIR"] = str(_TMP / "uploads")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import (  # noqa: E402
    Customer,
    ExpenseCategory,
    Farmer,
    InventoryItem,
    Product,
    User,
)
from app.models.enums import ProductCategory, Unit  # noqa: E402

ADMIN_EMAIL = "admin@milkleger.app"
ADMIN_PASSWORD = "Admin@12345"
STAFF_EMAIL = "staff@milkleger.app"
STAFF_PASSWORD = "Staff@12345"


@pytest.fixture(autouse=True)
def fresh_schema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def users(db):
    admin = User(
        email=ADMIN_EMAIL,
        full_name="Test Admin",
        role="admin",
        hashed_password=hash_password(ADMIN_PASSWORD),
    )
    staff = User(
        email=STAFF_EMAIL,
        full_name="Test Staff",
        role="staff",
        hashed_password=hash_password(STAFF_PASSWORD),
    )
    db.add_all([admin, staff])
    db.commit()
    return {"admin": admin, "staff": staff}


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    response = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture
def admin_headers(client, users) -> dict[str, str]:
    return _login(client, ADMIN_EMAIL, ADMIN_PASSWORD)


@pytest.fixture
def staff_headers(client, users) -> dict[str, str]:
    return _login(client, STAFF_EMAIL, STAFF_PASSWORD)


@pytest.fixture
def catalog(db):
    """A small but complete catalogue: raw milk, packaged milk, paneer."""
    products = {
        "raw": Product(
            sku="MILK-RAW",
            name="Raw Milk",
            category=ProductCategory.RAW_MILK,
            unit=Unit.LITER,
            unit_price=Decimal("45.00"),
            cost_price=Decimal("42.00"),
            is_raw_material=True,
            is_sellable=False,
            reorder_level=Decimal("0.000"),
        ),
        "milk": Product(
            sku="MILK-FC",
            name="Full Cream Milk",
            category=ProductCategory.RAW_MILK,
            unit=Unit.LITER,
            unit_price=Decimal("64.00"),
            reorder_level=Decimal("10.000"),
        ),
        "paneer": Product(
            sku="PANEER-K",
            name="Paneer",
            category=ProductCategory.PANEER,
            unit=Unit.KILOGRAM,
            unit_price=Decimal("400.00"),
            reorder_level=Decimal("3.000"),
        ),
        "curd": Product(
            sku="CURD-1K",
            name="Curd",
            category=ProductCategory.YOGURT,
            unit=Unit.KILOGRAM,
            unit_price=Decimal("95.00"),
            reorder_level=Decimal("2.000"),
        ),
    }
    db.add_all(products.values())
    db.flush()
    for product in products.values():
        db.add(
            InventoryItem(
                product_id=product.id,
                quantity_on_hand=Decimal("0.000"),
                average_cost=Decimal("0.00"),
            )
        )
    db.commit()
    return products


@pytest.fixture
def farmer(db):
    farmer = Farmer(
        code="F-0001",
        name="Test Farmer",
        village="Testville",
        phone="9000000000",
        default_rate_per_liter=Decimal("42.00"),
    )
    db.add(farmer)
    db.commit()
    return farmer


@pytest.fixture
def customer(db):
    customer = Customer(
        code="C-0001",
        name="Test Customer",
        phone="9111111111",
        credit_limit=Decimal("50000.00"),
    )
    db.add(customer)
    db.commit()
    return customer


@pytest.fixture
def walk_in_customer(db):
    customer = Customer(code="C-9999", name="Walk-in Retail", is_walk_in=True)
    db.add(customer)
    db.commit()
    return customer


@pytest.fixture
def expense_categories(db):
    names = ["Electricity", "Transport", "Salaries"]
    rows = [ExpenseCategory(name=n) for n in names]
    db.add_all(rows)
    db.commit()
    return {row.name: row for row in rows}


def receive(client, headers, product_id: int, quantity: str, unit_cost: str, reason="Opening"):
    response = client.post(
        f"/api/v1/products/{product_id}/adjust",
        headers=headers,
        json={
            "quantity_delta": quantity,
            "movement_type": "purchase",
            "unit_cost": unit_cost,
            "reason": reason,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()
