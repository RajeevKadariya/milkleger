"""FastAPI application factory."""
from __future__ import annotations

import datetime as dt

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.exceptions import DomainError
from app.core.logging import configure_logging, get_logger
from app.db.session import DBSessionMiddleware

logger = get_logger("app")

DESCRIPTION = """
**MilkLedger** is a dairy management backend covering procurement, production,
sales, receivables/payables, expenses, inventory traceability, reporting and
audit logging.

### Authentication
Call `POST /api/v1/auth/login` (or the `Authorize` button above using the
OAuth2 token endpoint) and send the access token as
`Authorization: Bearer <token>`.

* **admin** — full access, including reversals, user management and audit logs.
* **staff** — day-to-day operations; cannot reverse financial documents.

### Conventions
* Money is `NUMERIC(18,2)` and returned as a JSON string-free decimal.
* Quantities are `NUMERIC(14,3)`.
* Every list endpoint returns `{items, total, page, page_size, pages}`.
* Financial and stock documents are never deleted — they are reversed.
"""

TAGS_METADATA = [
    {"name": "auth", "description": "Sign in, refresh tokens, password changes."},
    {"name": "dashboard", "description": "Daily operational and financial overview."},
    {"name": "farmers", "description": "Suppliers, milk history, payables, statements."},
    {"name": "milk-collections", "description": "Morning and evening procurement."},
    {"name": "customers", "description": "Buyers, credit limits, receivables, statements."},
    {"name": "products", "description": "Catalogue, stock adjustments, movement history."},
    {"name": "inventory", "description": "Stock positions and the movement ledger."},
    {"name": "production", "description": "Batches that transform raw milk into products."},
    {"name": "sales", "description": "Cash and credit invoices, printable output."},
    {"name": "payments", "description": "Customer receipts and reversals."},
    {"name": "expenses", "description": "Categorised spend with optional attachments."},
    {"name": "reports", "description": "Period reports and CSV exports."},
    {"name": "audit", "description": "Immutable trail of financial/stock operations."},
    {"name": "settings", "description": "Admin-editable configuration."},
    {"name": "users", "description": "Account administration."},
]


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(
        title=f"{settings.app_name} API",
        description=DESCRIPTION,
        version="1.0.0",
        openapi_tags=TAGS_METADATA,
        openapi_url=f"{settings.api_v1_prefix}/openapi.json",
        docs_url="/docs",
        redoc_url="/redoc",
    )

    # Added first so CORS ends up outermost and still decorates error responses.
    # The DB session middleware commits the request transaction before the
    # response is sent (see app/db/session.py).
    app.add_middleware(DBSessionMiddleware)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition"],
    )

    @app.exception_handler(DomainError)
    async def domain_error_handler(_: Request, exc: DomainError) -> JSONResponse:
        if exc.status_code >= 500:  # pragma: no cover - defensive
            logger.exception("domain error: %s", exc.message)
        return JSONResponse(
            status_code=exc.status_code,
            content={"detail": exc.message, "code": exc.code, "details": exc.details},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
        problems = [
            {
                "field": ".".join(str(p) for p in err.get("loc", []) if p != "body"),
                "message": err.get("msg", "invalid value"),
            }
            for err in exc.errors()
        ]
        first = problems[0] if problems else {"field": "body", "message": "invalid request"}
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={
                "detail": f"{first['field']}: {first['message']}" if first["field"] else first["message"],
                "code": "validation_error",
                "details": {"errors": problems},
            },
        )

    app.include_router(api_router, prefix=settings.api_v1_prefix)

    @app.get("/health", tags=["system"], summary="Liveness and database probe")
    def health() -> dict:
        from sqlalchemy import text

        from app.db.session import engine

        database = "ok"
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
        except Exception as exc:  # pragma: no cover - depends on environment
            database = f"error: {exc}"
        return {
            "status": "ok" if database == "ok" else "degraded",
            "app": settings.app_name,
            "environment": settings.environment,
            "database": database,
            "time": dt.datetime.now(dt.UTC).isoformat(),
        }

    @app.get("/", include_in_schema=False)
    def root() -> dict:
        return {
            "name": settings.app_name,
            "docs": "/docs",
            "api": settings.api_v1_prefix,
        }

    return app


app = create_app()
