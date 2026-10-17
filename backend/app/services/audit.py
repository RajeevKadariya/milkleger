"""Audit trail helper.

Every money- or stock-relevant mutation calls :func:`record`.  Logs are
append-only; nothing in the application updates or deletes them.
"""
from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.models.user import User

# Actions that make up the "important financial / inventory operations" set.
FINANCIAL_ACTIONS = {
    "sale.create",
    "sale.reverse",
    "payment.create",
    "payment.reverse",
    "expense.create",
    "expense.reverse",
    "production.complete",
    "production.reverse",
    "inventory.adjust",
    "farmer_payment.create",
    "milk_collection.create",
    "milk_collection.reverse",
    "setting.update",
    "user.create",
    "user.update",
}


def _jsonable(value: Any) -> Any:
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, (dt.datetime, dt.date)):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: _jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_jsonable(v) for v in value]
    return value


def record(
    db: Session,
    *,
    actor: User | None,
    action: str,
    entity_type: str,
    entity_id: int | str | None = None,
    summary: str | None = None,
    changes: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    log = AuditLog(
        actor_id=actor.id if actor else None,
        actor_email=actor.email if actor else None,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        summary=summary,
        changes=_jsonable(changes) if changes else None,
        ip_address=ip_address,
    )
    db.add(log)
    db.flush()
    return log


def recent(db: Session, limit: int = 20) -> list[AuditLog]:
    return list(
        db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(limit))
    )
