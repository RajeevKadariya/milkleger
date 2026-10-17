"""Audit log access (admin only)."""
from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, Query
from sqlalchemy import func, or_, select

from app.api.deps import AdminUser, DbSession, PaginationDep
from app.models.audit import AuditLog
from app.schemas.common import Page
from app.schemas.reports import AuditLogOut

router = APIRouter(prefix="/audit-logs", tags=["audit"])


@router.get("", response_model=Page[AuditLogOut], summary="Browse the audit trail")
def list_audit_logs(
    db: DbSession,
    _: AdminUser,
    pagination: PaginationDep,
    date_from: dt.date | None = None,
    date_to: dt.date | None = None,
    action: str | None = None,
    entity_type: str | None = None,
    actor_id: int | None = None,
    q: str | None = Query(default=None, description="Search summary, actor email or entity id"),
) -> Page[AuditLogOut]:
    stmt = select(AuditLog)
    if date_from:
        stmt = stmt.where(func.date(AuditLog.created_at) >= date_from)
    if date_to:
        stmt = stmt.where(func.date(AuditLog.created_at) <= date_to)
    if action:
        stmt = stmt.where(AuditLog.action == action)
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)
    if actor_id:
        stmt = stmt.where(AuditLog.actor_id == actor_id)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(func.coalesce(AuditLog.summary, "")).like(like),
                func.lower(func.coalesce(AuditLog.actor_email, "")).like(like),
                func.lower(func.coalesce(AuditLog.entity_id, "")).like(like),
            )
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(AuditLog.id.desc()).offset(pagination.offset).limit(pagination.page_size)
        )
    )
    return Page.build(
        [AuditLogOut.model_validate(r) for r in rows], total, pagination.page, pagination.page_size
    )


@router.get("/actions", response_model=list[str], summary="Distinct actions present in the log")
def list_actions(db: DbSession, _: AdminUser) -> list[str]:
    return [
        row[0]
        for row in db.execute(select(AuditLog.action).distinct().order_by(AuditLog.action))
    ]
