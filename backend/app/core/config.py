from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_DIR = Path(__file__).resolve().parents[2]
_REPO_DIR = _BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(_REPO_DIR / ".env", _BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = "postgresql+psycopg://gift_app:gift_app@127.0.0.1:15432/gift_agent"
    admin_api_key: str = ""
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    app_secret_key: str = "gift-agent-dev-secret-change-me"
    session_cookie_name: str = "gift_session"
    session_expire_days: int = 30
    cookie_secure: bool = False
    cookie_samesite: str = "lax"
    frontend_url: str = "http://localhost:3000"
    email_dev_mode: bool = True
    owner_email: str = "owner@gift-agent.local"
    owner_password: str = ""
    api_title: str = "Gift Agent API"
    api_version: str = "0.1.0"
    sse_token_delay_seconds: float = 0.02
    llm_api_key: str = ""
    llm_base_url: str = "https://api.deepseek.com/v1"
    llm_model: str = "deepseek-chat"
    llm_extract_model: str = ""
    llm_timeout_seconds: float = 30.0
    llm_temperature: float = 0.2
    firecrawl_api_key: str = ""
    web_search_timeout_seconds: float = 45.0

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def llm_enabled(self) -> bool:
        return bool(self.llm_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()
