# Gift Agent

**对话式送礼推荐智能体 —— 把「送什么」聊成「就送这个，有据」。**

[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![pgvector](https://img.shields.io/badge/pgvector-1.0.0-4169E1?style=flat-square)](https://github.com/pgvector/pgvector)
[![Status](https://img.shields.io/badge/status-v0.1%20planning-yellow?style=flat-square)](docs/PLAN.md)

Gift Agent 是一个对话式送礼推荐智能体：通过多轮对话了解收礼人，从自建礼物库中检索、筛选候选礼物，给出带推荐理由和避雷提示的礼物方案。

> **状态：v0.1 规划阶段。** 数据库已在 VPS 就绪，前端演示已可运行（mock 数据），后端骨架正在搭建。完整架构见 [ARCHITECTURE.md](./ARCHITECTURE.md)。

## 为什么是 Gift Agent

送礼的难点不是找不到商品，而是不知道「送什么既合适又不踩雷」。Gift Agent 把这件事当成**决策辅助**问题：

- 先通过对话了解收礼人：关系、场合、预算、兴趣、禁忌、已经有什么；
- 再从自建礼物库做硬过滤和打分排序，而不是凭空生成；
- 最后给出 3–5 个有依据的推荐：为什么送它、什么情况下别送。

## 特性（v1 目标）

- **对话式画像采集**：信息不足时多轮追问，每轮只问最关键的一件事
- **基于自建礼物库的检索**：预算 / 关系 / 场合 / 标签 / 送礼历史过滤
- **带理由与避雷的推荐**：理由 grounded 到礼物库字段，critic 校验
- **流式聊天界面 + 结构化推荐卡片**：SSE 实时渲染
- **系统级界面**：亮 / 暗两套主题（默认跟随系统、可手动切换），玻璃材质与统一图标系统
- **评测集 + LLM-as-judge**：可回归地迭代 prompt 与模型

v1 不做：支付 / 账号 / 下单、多智能体、大规模爬虫 / 实时价格库存、移动端 App。

## 架构

```mermaid
flowchart LR
    U[用户] --> FE["Next.js 前端<br/>聊天 + 推荐卡片"]
    FE -->|"HTTP + SSE"| API["FastAPI 后端<br/>API / SSE"]
    API --> G["LangGraph 工作流"]
    G --> R["检索与排序"]
    G --> LLM["LLM API<br/>小模型 + 强模型"]
    R --> DB[("PostgreSQL 16 + pgvector<br/>业务表 / checkpoint / store")]
    G --> DB
```

当前开发期的数据库形态：

- 数据库运行在 ora-vpn 的 Docker 栈 `gift-agent-db`（PostgreSQL 16.16 + pgvector 1.0.0），只监听 VPS 的 `127.0.0.1:5432`，不对公网开放；
- 本地通过 SSH 隧道把 `127.0.0.1:15432` 转发到 VPS 的 `127.0.0.1:5432`，后端用 `postgresql+psycopg://...` 连接；
- 第一版完成后走 CI/CD 部署：后端与数据库走 Docker 内网，nginx 在 443 反代 API。

详细设计（Agent 工作流、数据模型、API、评测体系）见 [ARCHITECTURE.md](./ARCHITECTURE.md)。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | Next.js（App Router）+ TypeScript + Tailwind CSS |
| 后端 | Python 3.12 + FastAPI + Pydantic v2 |
| 编排 | LangGraph（AsyncPostgresSaver / AsyncPostgresStore） |
| 数据访问 | SQLAlchemy 2.0 async + psycopg 3 + Alembic |
| 数据库 | PostgreSQL 16 + pgvector |
| 模型 | OpenAI 兼容 API（小模型抽取 / 追问，强模型排序 / 理由 / 评审） |
| 可观测 | LangSmith（或 Langfuse） |
| 工程化 | uv · ruff · mypy · pytest；pnpm · ESLint · Prettier |

## 仓库结构

```
gift-agent/
├── ARCHITECTURE.md          # 架构设计
├── docs/
│   ├── PLAN.md              # 基础开发计划
│   ├── CODING_STANDARDS.md  # 前后端代码规范
│   └── DESIGN_SYSTEM.md     # 视觉与交互规范（Apple Liquid Glass 风格 + 双主题）
├── infra/db/                # 数据库 Docker 栈（compose.yaml + .env.example）
├── scripts/db-tunnel.ps1    # 本地 SSH 隧道
├── backend/                 # FastAPI + LangGraph（规划中）
├── frontend/                # Next.js 前端（当前为 mock 演示数据）
└── data/                    # 礼物种子数据（规划中）
```

## 本地开发

### 0. 前置要求

- Python 3.12+、[uv](https://docs.astral.sh/uv/)
- Node.js 22+、pnpm 10+（`corepack enable`；如果 corepack 没有写权限，用 `npm install -g pnpm`）
- Git
- 数据库二选一：
  - **维护者方式（当前项目）**：能 SSH 到 ora-vpn，通过隧道连 VPS 上的数据库；
  - **外部贡献者方式**：本机有 Docker，自己起同款数据库。

### 1. 获取代码

```bash
git clone https://github.com/digitalPartty/gift-agent.git
cd gift-agent
```

### 2. 准备数据库

**方式 A：SSH 隧道（项目当前开发方式）**

`~/.ssh/config` 里需要有 `ora-vpn` 主机别名（HostName / User / IdentityFile 向维护者获取）。然后：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/db-tunnel.ps1
```

保持该窗口运行：本机 `127.0.0.1:15432` → VPS `127.0.0.1:5432`。DBX 连接 `gift-agent (ora-vpn)` 也走这条隧道。

**方式 B：本机 Docker**

```bash
cp infra/db/.env.example infra/db/.env   # 填一个强密码
docker compose -f infra/db/compose.yaml --env-file infra/db/.env up -d
```

compose 默认把数据库端口绑定在 `127.0.0.1:5432`。

**配置连接串**：

```bash
cp .env.example .env
```

- 方式 A：`DATABASE_URL=postgresql+psycopg://gift_app:<password>@127.0.0.1:15432/gift_agent`
- 方式 B：`DATABASE_URL=postgresql+psycopg://gift_app:<password>@127.0.0.1:5432/gift_agent`

真实密码只放本地 `.env`，不要提交。

### 3. 启动前端（当前可用，mock 数据）

```bash
cd frontend
pnpm install
pnpm dev
```

打开 http://localhost:3000 。默认展示一段完整示例对话；右上角「新对话」可以重新走一遍脚本流程。前端目前用 `lib/mock-data.ts` 的演示数据，尚未接后端 SSE API。

### 4. 启动后端（骨架落地后可用）

```bash
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload
```

> 当前 `backend/` 尚未创建，后端命令在 M0 骨架提交后可用。数据库和隧道现在就可以用。

## 质量与测试

```bash
# backend
uv run ruff check .
uv run ruff format --check .
uv run mypy .
uv run pytest

# frontend
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm verify:ui   # 需先运行 pnpm dev
```

## 开发计划

见 [docs/PLAN.md](./docs/PLAN.md)：

- **M0**：仓库骨架 + 对话画像 + 检索排序 + 理由 + 卡片 UI，一次完整对话给出 3 条带理由的推荐
- **M1**：critic 回退、长期记忆、30 条评测集
- **M2**：上线 + CI/CD、LangSmith、成本面板
- **M3**：扩展场景、反馈闭环、pgvector 混合检索

## 贡献

- 代码规范：[docs/CODING_STANDARDS.md](./docs/CODING_STANDARDS.md)
- 视觉与交互规范：[docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md)
- 提交信息使用 Conventional Commits（`feat:` / `fix:` / `docs:` / `refactor:` / `test:` / `chore:` / `ci:`）
- 从 `main` 切短分支开发，PR 合并前保证 lint / typecheck / test 通过

## 文档

- [ARCHITECTURE.md](./ARCHITECTURE.md) — 总体架构、Agent 工作流、数据模型、API、评测体系
- [docs/PLAN.md](./docs/PLAN.md) — 基础开发计划与验收标准
- [docs/CODING_STANDARDS.md](./docs/CODING_STANDARDS.md) — 前端 / 后端代码规范
- [docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md) — 视觉与交互规范、主题 token、组件与图标约定

## License

许可证待定（建议 MIT）。选定后会补充 `LICENSE` 文件。
