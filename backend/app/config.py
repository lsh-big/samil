import json
import os
import secrets
import time
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "S-Design AI"
    database_url: str = f"sqlite:///{(BASE_DIR / 'data' / 'sdesign.db').as_posix()}"
    secret_key: str = ""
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


def _local_secret_key() -> str:
    path = BASE_DIR / "data" / ".secret_key"
    path.parent.mkdir(parents=True, exist_ok=True)
    key = secrets.token_urlsafe(48)
    try:
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        for _ in range(50):
            existing = path.read_text(encoding="utf-8").strip()
            if existing:
                return existing
            time.sleep(0.01)
        raise RuntimeError(f"Empty secret key file: {path}")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(key)
    return key


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if not settings.secret_key:
        settings.secret_key = _local_secret_key()
    return settings


@lru_cache
def get_tenant() -> dict:
    tenant_file = BASE_DIR / "tenants" / f"{get_settings().tenant}.json"
    if not tenant_file.exists():
        tenant_file = BASE_DIR / "tenants" / "demo.json"
    return json.loads(tenant_file.read_text(encoding="utf-8"))
