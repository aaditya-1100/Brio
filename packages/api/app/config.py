import os
from dotenv import load_dotenv
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

load_dotenv(override=os.environ.get("BUGSNAP_TESTING") != "1")

_DEFAULT_DEV_SECRET = "dev-secret-key-change-in-production"


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env file."""

    ENVIRONMENT: str = "development"
    DATABASE_URL: str = "sqlite+aiosqlite:///./bugsnap_dev.db"
    SUPABASE_URL: str = ""
    SUPABASE_ANON_KEY: str = ""
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SUPABASE_RECORDINGS_BUCKET: str = "bugsnap-recordings"
    SECRET_KEY: str = _DEFAULT_DEV_SECRET
    ENCRYPTION_KEY: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    SIGNED_URL_EXPIRY_SECONDS: int = 300
    CORS_ORIGINS: str = "http://localhost:3000"
    ALLOWED_EXTENSION_IDS: str = ""
    GEMINI_API_KEY: str = ""
    GITHUB_CLIENT_ID: str = ""
    GITHUB_CLIENT_SECRET: str = ""
    GITHUB_REDIRECT_URI: str = "http://localhost:3000/api/auth/github/callback"
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = ""
    EMAIL_PROVIDER: str = "brevo"
    BREVO_API_KEY: str = ""
    EMAIL_FROM: str = ""
    EMAIL_FROM_NAME: str = "BugSnap"
    EMAIL_REPLY_TO: str = ""
    FRONTEND_URL: str = "https://bugsnap-flow.vercel.app"
    BACKEND_URL: str = "https://bugsnap-api-sandy.vercel.app"

    @field_validator("GITHUB_REDIRECT_URI", mode="before")
    @classmethod
    def normalize_github_redirect_uri(cls, v: str) -> str:
        return v.strip().rstrip("/") if isinstance(v, str) else v

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if self.ENVIRONMENT.strip().lower() == "production":
            if self.SECRET_KEY == _DEFAULT_DEV_SECRET or len(self.SECRET_KEY) < 32:
                raise ValueError(
                    "SECRET_KEY must be set to a strong (>=32 char) random value in production."
                )
        return self

    @property
    def async_database_url(self) -> str:
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            return "postgresql+asyncpg://" + url[len("postgres://") :]
        if url.startswith("postgresql://") and "+asyncpg" not in url:
            return "postgresql+asyncpg://" + url[len("postgresql://") :]
        return url

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def allowed_extension_ids_list(self) -> list[str]:
        return [ext_id.strip() for ext_id in self.ALLOWED_EXTENSION_IDS.split(",") if ext_id.strip()]


settings = Settings()
