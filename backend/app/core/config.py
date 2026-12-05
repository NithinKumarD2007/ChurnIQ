from functools import lru_cache
from typing import List, Optional

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = "ChurnIQ API"
    app_env: str = "development"
    app_version: str = "0.1.0"
    log_level: str = "INFO"
    cors_origins: str = "http://localhost:5173"

    risk_threshold_high: float = 0.70
    risk_threshold_medium: float = 0.40
    model_artifact_path: str = "artifacts/churn_pipeline_v1.joblib"
    max_csv_upload_mb: int = 10

    # Supabase PostgreSQL & Auth configuration
    supabase_url: Optional[str] = None
    supabase_anon_key: Optional[str] = None
    supabase_service_role_key: Optional[str] = None
    supabase_jwt_secret: Optional[str] = None
    database_url: Optional[str] = None

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_supabase_configured(self) -> bool:
        return bool(
            self.supabase_url
            and self.supabase_anon_key
            and "your-project" not in self.supabase_url
        )

    @field_validator("risk_threshold_high", "risk_threshold_medium")
    @classmethod
    def validate_threshold_range(cls, value: float) -> float:
        if not 0.0 <= value <= 1.0:
            raise ValueError("Risk threshold must be between 0.0 and 1.0")
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
