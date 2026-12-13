import json
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "S-Design AI"
    database_url: str = f"sqlite:///{(BASE_DIR / 'data' / 'sdesign.db').as_posix()}"
    secret_key: str = "change-this-secret-key-in-production"
    access_token_expire_minutes: int = 480
    storage_dir: Path = BASE_DIR / "storage"
    max_upload_mb: int = 50
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    tenant: str = "demo"
    openai_api_key: str = ""
    external_ai_enabled: bool = False
    log_level: str = "INFO"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def ai_connected(self) -> bool:
        return bool(self.openai_api_key) and self.external_ai_enabled


@lru_cache
def get_settings() -> Settings:
    return Settings()


@lru_cache
def get_tenant() -> dict:
    tenant_file = BASE_DIR / "tenants" / f"{get_settings().tenant}.json"
    if not tenant_file.exists():
        tenant_file = BASE_DIR / "tenants" / "demo.json"
    return json.loads(tenant_file.read_text(encoding="utf-8"))
