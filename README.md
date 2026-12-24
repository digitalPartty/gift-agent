# Gift Agent

**对话式送礼推荐智能体 —— 把「送什么」聊成「就送这个，有据」。**

[![Python 3.12+](https://img.shields.io/badge/Python-3.12%2B-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![pgvector](https://img.shields.io/badge/pgvector-1.0.0-4169E1?style=flat-square)](https://github.com/pgvector/pgvector)
[![Status](https://img.shields.io/badge/status-v0.2%20running-brightgreen?style=flat-square)](docs/PLAN.md)

Gift Agent 是一个对话式送礼推荐智能体：先通过多轮对话梳理收礼人、场合、预算和送礼目的，信息齐备后由用户确认，再联网搜索真实信息，给出送礼教练策略和有来源的礼物方向。旧版礼物库仅保留在管理页，不参与推荐。

> **状态：v0.3 可运行。** 定位是「送礼与人情世故教练」：普通对话只做 SSE 流式回复，资料齐了停在「生成礼物推荐」按钮，等用户确认后联网搜索真实信息，再给出**送礼教练策略**（关系判断、送礼后可能带来什么、怎么送、没达到预期怎么处理）+ 有来源的礼物方向。用户功能见 [docs/USER_FEATURES.md](./docs/USER_FEATURES.md)，完整架构见 [ARCHITECTURE.md](./ARCHITECTURE.md)。

## 为什么是 Gift Agent

送礼的难点不是找不到商品，而是不知道「送什么既合适又不踩雷」。Gift Agent 把这件事当成**决策辅助**问题：

- 先通过对话了解收礼人：关系、场合、预算、兴趣、禁忌、已经有什么；
- 信息齐备后停在「生成礼物推荐」按钮，等用户确认再联网搜索；
- 最后给出送礼教练策略（关系判断、怎么送、可能带来什么、没达到预期怎么处理）和有来源的礼物方向。

## 特性（v0.2）

- **对话式画像采集**：信息不足时多轮追问，每轮只问最关键的一件事
- **开放式画像字段**：场合用 `occasion` 规范码 + `occasion_text` 原文双字段（成人礼、谢师宴等枚举外场合也能识别），`gift_goal` 为自由文本；`reconcile_profile` 会用已有线索自动补齐画像
- **确认后联网搜索**：先搜真实信息，再把画像、原话和搜索结果交给模型
- **送礼教练策略 + 带来源的礼物方向**：给出关系判断、送礼方式、边界与 3–5 条有来源的方向
- **硬约束与来源核验**：预算区间、禁忌/已有冲突、逐字原话不过关会带原因重试；生成后抓取来源页核对名称与价格，核验不了明确标「参考方向，未核验价格」
- **评测门槛**：`backend/evals/run_eval.py` 用带标准答案的场景统计预算合规率、来源支持率、价格命中率与禁忌冲突率，CI 不过门槛不部署
- **流式聊天界面 + 结构化报告**：SSE 实时渲染进度、教练报告与推荐卡片
- **系统级界面**：亮 / 暗两套主题（默认跟随系统、可手动切换），玻璃材质与统一图标系统
- **用户账号与个人中心**：邮箱 + 密码注册（一次性邀请码）、邮箱验证、找回密码、登录态、昵称与密码管理、我的对话、收藏夹、收礼人档案
- **按用户的模型与搜索资源配置**：用户可保存多套自己的 OpenAI 兼容模型配置和搜索配置（Firecrawl / Tavily / Exa / Serper / 博查 / SearXNG）；管理员在后台维护平台模型和平台搜索资源，并按用户分别授权“可用平台模型”“可用平台搜索”
- **数据隔离**：对话、收礼人档案、收藏和资源全部按用户隔离；管理员仍可通过 `ADMIN_API_KEY` 后台查看全部数据
- **管理后台**：礼物库、会话记录、模型提供商配置（`/admin`）

当前不做：支付 / 下单、多智能体、大规模爬虫 / 实时价格库存、移动端 App。

## 架构

```mermaid
flowchart LR
    U[用户] --> FE["Next.js 前端<br/>聊天 + 教练报告"]
    FE -->|"HTTP + SSE"| API["FastAPI 后端<br/>API / SSE"]
    API --> COACH["对话画像与送礼教练<br/>conversation / web_coach"]
    COACH --> LLM["OpenAI 兼容模型 API<br/>抽取 / 追问 / 教练策略"]
    COACH --> SEARCH["联网搜索<br/>Firecrawl → Keenable"]
    COACH --> DB[("PostgreSQL 16<br/>业务表")]
    API --> ADMIN["/admin 管理页<br/>礼物库 / 会话 / 模型"]
    ADMIN --> DB
```

当前开发期的数据库形态：

- 数据库运行在 ora-vpn 的 Docker 栈 `gift-agent-db`（PostgreSQL 16.16 + pgvector 1.0.0），只监听 VPS 的 `127.0.0.1:5432`，不对公网开放；
- 本地通过 SSH 隧道把 `127.0.0.1:15432` 转发到 VPS 的 `127.0.0.1:5432`，后端用 `postgresql+psycopg://...` 连接；
- 第一版完成后走 CI/CD 部署：后端与数据库走 Docker 内网，nginx 在 443 反代 API。

当前实现链路：**SSE 对话 → ready → 用户确认 → 联网搜索 → 教练策略 + 带来源的礼物方向**（`app/services/web_coach.py`、`app/integrations/web_search.py`）。旧版数据库礼物库仅保留在管理页，不再参与推荐；LangGraph、critic 与 LangSmith / Langfuse 尚未接入。

详细设计（Agent 工作流、数据模型、API、评测体系）见 [ARCHITECTURE.md](./ARCHITECTURE.md)。

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | Next.js（App Router）+ TypeScript + Tailwind CSS |
| 后端 | Python 3.12 + FastAPI + Pydantic v2 |
| 编排 | FastAPI 内的显式 SSE 流程（`conversation.py` / `web_coach.py`），未接入 LangGraph |
| 数据访问 | SQLAlchemy 2.0 async + psycopg 3 + Alembic |
| 数据库 | PostgreSQL 16（使用 pgvector 镜像，当前业务表未做向量检索） |
| 模型 | OpenAI 兼容 API（画像抽取 / 追问 / 送礼教练与礼物方向） |
| 联网搜索 | Firecrawl 搜索 API，失败时回退 Keenable |
| 可观测 | 当前未接入 LangSmith / Langfuse |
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
├── backend/                 # FastAPI 后端（API / SSE / 管理接口 / 测试）
├── frontend/                # Next.js 前端（聊天页 + /admin 管理后台）
└── data/                    # 礼物种子数据（51 条）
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

### 3. 启动后端

```bash
cd backend
uv sync
uv run alembic upgrade head
uv run python scripts/seed_owner.py --email you@example.com --password '你的密码'
uv run python scripts/seed_gifts.py
uv run python run.py --port 8001
```

后端在 `http://127.0.0.1:8001`，`GET /health` 应返回 `{"status":"ok","database":"ok"}`。
Windows 请用 `run.py`：它把事件循环设为 SelectorEventLoop，psycopg 异步驱动在 Windows 下需要它。
管理端接口需要根 `.env` 里的 `ADMIN_API_KEY`；未配置时 `/api/admin/*` 返回 503。
迁移 `0004_user_features` 会创建占位 owner 用户并把现有对话、收礼人档案归到该用户；`scripts/seed_owner.py` 用给定邮箱和密码把这个归属用户的登录信息设好。
用户账号相关环境变量见 `.env.example`：`APP_SECRET_KEY`（会话/API Key 加密，生产必须改）、`COOKIE_SECURE`、`COOKIE_SAMESITE`、`FRONTEND_URL`、`EMAIL_DEV_MODE`、`OWNER_EMAIL`。

### 4. 启动前端

```bash
cd frontend
pnpm install
pnpm dev
```

打开 http://localhost:3000 。本地 `frontend/.env.local` 的 `NEXT_PUBLIC_API_BASE_URL=http://localhost:8001` 让浏览器直接请求后端 SSE——必须使用 `localhost`（与页面同站，HttpOnly Cookie 才会带上）；Next dev 的 rewrites 代理约 30 秒就会断开长连接，生成推荐可能因此拿不到结果（未设置该变量时仍走 `next.config.ts` 的 rewrites，`BACKEND_URL` 默认 `http://127.0.0.1:8001`）。对话走真实 SSE API，刷新会恢复当前用户最近一次会话；右上角「新对话」重新开始。

用户打开 http://localhost:3000 会被要求登录：注册需要管理员在 `/admin` → 邀请码 生成的一次性邀请码；注册后开发模式会在页面返回邮箱验证链接（同时写到后端日志），验证通过后登录。登录后右上角用户菜单进入个人中心：账号资料与密码、我的对话、收藏夹、收礼人档案、模型与搜索配置。

管理后台在 http://localhost:3000/admin ，输入 `ADMIN_API_KEY` 登录：概览统计、礼物库搜索 / 新增 / 编辑 / 上下架、会话记录详情、收礼人档案、用户与授权、邀请码、平台搜索资源、模型设置。普通用户账号不能进入管理后台。
`ADMIN_API_KEY` 只保存在当前标签页的 sessionStorage，关闭标签页即失效。

### 5. 配置模型与搜索（平台资源 / 用户自有资源）

平台资源：打开 `/admin` → 模型 → **添加模型提供商**（DeepSeek / OpenAI / Kimi / 智谱 GLM 预设或自定义 OpenAI 兼容 API），把要开放给用户的模型设为“平台可用”；`/admin` → 搜索资源 添加平台搜索提供商（Firecrawl / Tavily / Exa / Serper / 博查 / SearXNG）并设为可用。再到 `/admin` → 用户与授权 给目标用户打开“平台模型授权”和/或“平台搜索授权”。授权只是开关，没有次数或费用配额。

用户自有资源：登录用户在 `/account` → 模型与搜索 中可以保存多套自己的模型配置（OpenAI 兼容 Base URL、API Key、模型名）和搜索配置（六家之一），并选择当前使用项；也可以选择管理员授权给自己的平台资源。没有可用配置时会拦住对应功能并引导配置：发起对话需要模型，生成推荐需要模型和搜索。

保存后的 API 密钥只写：接口只返回脱敏预览，不返回明文，数据库中以 `APP_SECRET_KEY` 加密存储。当前选中的资源失败时直接报错，不会自动切换其他资源，也不会回退到环境变量；Firecrawl 留空 API Key 时保留原版免密搜索及 Keenable 回退。

生成礼物推荐时：**先联网搜索**（使用该用户当前选择的搜索配置）→ 把画像、画像原话、搜索结果拼进 `WEB_COACH_SYSTEM` 提示词 → 模型输出 `coach`（送礼教练的六段关系策略）和 3–5 条只引用搜索结果 URL 的礼物方向。提示词模板在 `backend/app/services/prompts/__init__.py`。旧 `.env` 的 `LLM_*` / `FIRECRAWL_API_KEY` 不再作为普通用户后备。

## 质量与测试

```bash
# backend
uv run ruff check .
uv run ruff format --check .
uv run mypy .
uv run pytest -m "not integration"
uv run pytest -m integration   # 需先准备已迁移的 PostgreSQL

# frontend
pnpm lint
pnpm typecheck
pnpm format:check
pnpm test
pnpm build
pnpm verify:ui   # 需先运行 pnpm dev 和后端（含真实提交流程与 /admin 冒烟）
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
