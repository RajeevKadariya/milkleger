"""Aggregate v1 API router."""
from __future__ import annotations

from fastapi import APIRouter

from app.api.v1.endpoints import (
    audit,
    auth,
    customers,
    dashboard,
    deliveries,
    expenses,
    farmers,
    inventory,
    milk_collections,
    payments,
    production,
    products,
    reports,
    sales,
    users,
)
from app.api.v1.endpoints import (
    settings as settings_endpoints,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(farmers.router)
api_router.include_router(milk_collections.router)
api_router.include_router(customers.router)
api_router.include_router(deliveries.router)
api_router.include_router(deliveries.profile_router)
api_router.include_router(products.router)
api_router.include_router(inventory.router)
api_router.include_router(production.router)
api_router.include_router(sales.router)
api_router.include_router(payments.router)
api_router.include_router(expenses.router)
api_router.include_router(dashboard.router)
api_router.include_router(reports.router)
api_router.include_router(audit.router)
api_router.include_router(settings_endpoints.router)
