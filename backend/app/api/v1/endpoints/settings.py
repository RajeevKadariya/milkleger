"""Application settings (admin editable key/value store)."""
from __future__ import annotations

from fastapi import APIRouter
from sqlalchemy import select

from app.api.deps import AdminUser, CurrentUser, DbSession
from app.models.audit import AppSetting
from app.schemas.reports import SettingOut, SettingUpdate
from app.services import app_settings, audit

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=list[SettingOut], summary="List settings")
def list_settings(db: DbSession, _: CurrentUser) -> list[AppSetting]:
    app_settings.ensure_defaults(db)
    return list(db.scalars(select(AppSetting).order_by(AppSetting.key)))


@router.put("/{key}", response_model=SettingOut, summary="Update a setting (admin only)")
def update_setting(key: str, payload: SettingUpdate, db: DbSession, actor: AdminUser) -> AppSetting:
    setting = db.get(AppSetting, key)
    if setting is None:
        setting = AppSetting(key=key, value=payload.value, description="Custom setting")
        db.add(setting)
    before = setting.value
    setting.value = payload.value
    db.flush()
    audit.record(
        db,
        actor=actor,
        action="setting.update",
        entity_type="app_setting",
        entity_id=key,
        summary=f"Set {key} to {payload.value!r}",
        changes={"before": before, "after": payload.value},
    )
    return setting
