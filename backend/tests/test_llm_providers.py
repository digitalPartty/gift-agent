import httpx
import pytest

from app.services.llm_providers import LLMProbeError, mask_api_key, probe_models


def test_mask_api_key_never_reveals_the_secret():
    assert mask_api_key("") == ""
    assert mask_api_key("sk-1234567890abcdef") == "sk-12••••••••cdef"
    assert mask_api_key("pk_1234567890abcdef") == "pk_12••••••••cdef"
    assert mask_api_key("short") == "•" * 12


@pytest.mark.asyncio
async def test_probe_models_parses_openai_model_list():
    seen: dict[str, str] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["auth"] = request.headers.get("authorization", "")
        return httpx.Response(
            200,
            json={"data": [{"id": "deepseek-chat"}, {"id": "deepseek-reasoner"}]},
        )

    models = await probe_models(
        "https://gateway.example/v1/",
        "sk-test",
        transport=httpx.MockTransport(handler),
    )
    assert [model.id for model in models] == ["deepseek-chat", "deepseek-reasoner"]
    assert seen["url"] == "https://gateway.example/v1/models"
    assert seen["auth"] == "Bearer sk-test"


@pytest.mark.asyncio
async def test_probe_models_rejects_unknown_shape():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"unexpected": True})

    with pytest.raises(LLMProbeError):
        await probe_models(
            "https://gateway.example/v1",
            "sk-test",
            transport=httpx.MockTransport(handler),
        )


@pytest.mark.asyncio
async def test_probe_models_does_not_read_proxy_environment(monkeypatch):
    """Windows NO_PROXY may contain [::1], which makes httpx.InvalidURL in the proxy path."""
    captured: dict[str, object] = {}

    class FakeResponse:
        status_code = 200

        def json(self) -> dict[str, object]:
            return {"data": [{"id": "model-a"}]}

    class FakeAsyncClient:
        def __init__(self, **kwargs: object) -> None:
            captured.update(kwargs)

        async def __aenter__(self) -> "FakeAsyncClient":
            return self

        async def __aexit__(self, *_args: object) -> None:
            return None

        async def get(self, *_args: object, **_kwargs: object) -> FakeResponse:
            return FakeResponse()

    monkeypatch.setattr(httpx, "AsyncClient", FakeAsyncClient)
    await probe_models("https://gateway.example/v1", "sk-test")
    assert captured.get("trust_env") is False
