import httpx


def create_http_client(
    *,
    timeout: float,
    transport: httpx.AsyncBaseTransport | None = None,
) -> httpx.AsyncClient:
    """Build an HTTP client that ignores proxy environment variables."""
    return httpx.AsyncClient(timeout=timeout, transport=transport, trust_env=False)
