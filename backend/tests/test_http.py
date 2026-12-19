import httpx

from app.integrations.http import create_http_client


def test_create_http_client_disables_proxy_environment(monkeypatch):
    captured: dict[str, object] = {}

    class FakeAsyncClient:
        def __init__(self, **kwargs: object) -> None:
            captured.update(kwargs)

    monkeypatch.setattr(httpx, "AsyncClient", FakeAsyncClient)
    create_http_client(timeout=3.0)
    assert captured == {"timeout": 3.0, "transport": None, "trust_env": False}
