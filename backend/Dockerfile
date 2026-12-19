# Gift Agent API —— 由 .github/workflows/deploy.yaml 在 GitHub arm64 runner 上构建
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

WORKDIR /app

# 先装依赖（利用 Docker 层缓存）；package=false，无须 install project
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY . .

ENV PATH="/app/.venv/bin:$PATH"

EXPOSE 8001

# 启动前自动把数据库迁移到 head（幂等），再起 uvicorn
CMD ["sh", "-c", "alembic upgrade head && python run.py --host 0.0.0.0 --port 8001"]
