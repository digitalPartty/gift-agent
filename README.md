# Gift Agent

对话式送礼推荐智能体：多轮对话了解收礼人，检索并筛选候选礼物，给出带理由和避雷提示的推荐方案。

> 状态：规划阶段（v0.1）
> 完整架构见 [ARCHITECTURE.md](./ARCHITECTURE.md)

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | Next.js（App Router）+ TypeScript + Tailwind |
| 后端 | Python + FastAPI + LangGraph + Pydantic v2 |
| 数据库 | PostgreSQL 16 + pgvector |
| 模型 | OpenAI 兼容 API（小模型 + 强模型分级） |
| 可观测 | LangSmith（或 Langfuse） |

## 文档

- [ARCHITECTURE.md](./ARCHITECTURE.md)：总体架构、Agent 工作流、数据模型、API、评测体系、里程碑

## 本地开发数据库

数据库运行在 ora-vpn 的 Docker 栈 `/opt/stacks/gift-agent-db`（PostgreSQL 16 + pgvector 1.0.0），只监听 VPS 的 `127.0.0.1:5432`，不开放公网。

1. 本机启动 SSH 隧道（需要 `~/.ssh/config` 里有 `ora-vpn` 别名）：

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/db-tunnel.ps1
   ```

2. 本地 `.env` 使用 `DATABASE_URL=postgresql+asyncpg://gift_app:<password>@127.0.0.1:15432/gift_agent`（模板见 `.env.example`）。
3. DBX 里的连接 `gift-agent (ora-vpn)` 指向 `127.0.0.1:15432 / gift_agent`，同样依赖隧道。

VPS 上的栈定义见 `infra/db/compose.yaml`；真实密码只在 VPS 的 `/opt/stacks/gift-agent-db/.env` 和本地 `.env`，均不进 Git。

## 下一步

- [ ] 搭仓库骨架（backend / frontend / docker-compose）
- [ ] 建表并准备礼物种子数据
- [ ] 实现 LangGraph 工作流第一版
