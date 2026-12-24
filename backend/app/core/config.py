"""Application settings. Every secret or deployment-specific value comes from the environment."""

from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(PROJECT_DIR / ".env", BACKEND_DIR / ".env"), env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "Bijli Buddy API"
    app_version: str = "1.0.0"

    database_url: str = f"sqlite:///{BACKEND_DIR / 'bijli_buddy.db'}"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    timezone: str = "Asia/Karachi"

    # Optional. The assistant uses its built-in rules when no key is set.
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.8-flash"
    gemini_timeout_seconds: float = 12.0
    # Tried for photos when the main model is busy, over its quota or retired.
    gemini_fallback_model: str = "gemini-3.5-flash-lite"
    gemini_photo_timeout_seconds: float = 30.0

    # Built frontend, served by the API in the single-container deployment.
    frontend_dist: str = str(PROJECT_DIR / "frontend" / "dist")

    @field_validator("database_url")
    @classmethod
    def use_psycopg3(cls, value: str) -> str:
        """Hosting services hand out postgres:// URLs; SQLAlchemy needs the driver named."""
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix):]
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip().rstrip("/") for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
