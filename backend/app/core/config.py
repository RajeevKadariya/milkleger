"""Application settings, loaded from environment variables / .env."""
from __future__ import annotations

import functools
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- General ---
    app_name: str = "MilkLedger"
    environment: Literal["development", "test", "production"] = "development"
    debug: bool = False
    api_v1_prefix: str = "/api/v1"

    # --- Database ---
    # PostgreSQL in Docker; SQLite is supported for zero-dependency local test runs.
    database_url: str = Field(
        default="postgresql+psycopg://milkleger:milkleger@localhost:5432/milkleger"
    )
    db_echo: bool = False
    db_pool_size: int = 10
    db_max_overflow: int = 20

    # --- Security ---
    secret_key: str = "change-me-in-production"
    access_token_expire_minutes: int = 60 * 12
    refresh_token_expire_minutes: int = 60 * 24 * 14
    jwt_algorithm: str = "HS256"

    # --- CORS ---
    cors_origins: str = "http://localhost:5173,http://localhost:4173,http://localhost:3000"

    # --- Uploads ---
    upload_dir: str = "./var/uploads"
    max_upload_bytes: int = 5 * 1024 * 1024

    # --- Seed ---
    seed_admin_email: str = "admin@milkleger.app"
    seed_admin_password: str = "Admin@12345"
    seed_staff_email: str = "staff@milkleger.app"
    seed_staff_password: str = "Staff@12345"

    @field_validator("secret_key")
    @classmethod
    def _warn_default_secret(cls, v: str, info) -> str:  # noqa: ANN001
        env = (info.data or {}).get("environment")
        if env == "production" and v == "change-me-in-production":
            raise ValueError("SECRET_KEY must be set to a strong value in production")
        return v

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@functools.lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
