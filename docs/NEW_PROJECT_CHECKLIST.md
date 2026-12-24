# 新开项目启动清单（gift-agent 复盘）

> 依据：2026-12-18 17:56 至 2026-12-19 23:36 的 9 个 gift-agent 会话（约 1.3 万条记录），以及仓库里的 README / ARCHITECTURE / PLAN / CODING_STANDARDS / DESIGN_SYSTEM / PONYTAIL_REVIEW。
> 一句话：**先把定位和文档写清楚，再按「数据库 → 前端 → 后端 → AI 闭环 → 质量关 → CI/CD」的顺序打通。**

## 1. 全景顺序

```
立项/定位 → Git 仓库 → 数据库 → 文档 → 前端 → 后端 → AI 闭环 → review/重构 → CI/CD → 安全清理
```

| 阶段 | 关键动作 | 本次产出 |
|---|---|---|
| 立项 | 一句话定位、做/不做、选型决策 | ARCHITECTURE.md |
| 仓库 | git init + GitHub remote + 初始 push | main 分支、9 个 commit |
| 数据库 | VPS Docker 独立栈 + SSH 隧道 + DBX | infra/db、scripts/db-tunnel.ps1 |
| 文档 | README / 架构 / 计划 / 代码规范 / 设计规范 | docs/* |
| 前端 | Next.js + Liquid Glass 双主题 | frontend/ |
| 后端 | FastAPI + SQLAlchemy + Alembic | backend/ |
| AI 闭环 | SSE 对话 → 画像 → ready → 确认 → 联网搜索 → 教练 + 有来源方向 | web_coach.py |
| 质量 | ruff / mypy / pytest + pnpm 各门 + review | 52 个后端测试 / 10 个前端测试 |
| 上线 | Docker + GitHub Actions + nginx + SSL | deploy/、.github/ |

## 2. 第 0 步：立项（写代码之前）

- 写一句话定位 + 核心判断（gift-agent：「送礼是决策辅助，不是商品搜索」）。
- 写清 **做 / 不做**（v1 不做支付、账号、多智能体、爬虫、App）。
- 写明目标优先级（技术目标 vs 产品目标）。
- 写 **关键选型决策表**：选了什么 / 为什么 / 没选什么。
- 涉及服务器、架构的大改动：**先给方案和验收，等一句话确认再动手**（这次用户明确说过「告诉我结果，再动手」）。

## 3. Git 仓库第一天

- `git init -b main` → `git remote add origin <GitHub URL>` → 初始 commit（README + ARCHITECTURE）→ `git push -u origin main`。
- `.gitignore` 先写：`.env`、`.venv`、`node_modules`、`.next`、`__pycache__` 等；`.env.example` 写全并带注释，真实值只在本地 `.env`。
- `.editorconfig`：UTF-8、LF、文件末尾空行、缩进。
- 提交信息走 Conventional Commits（`feat:` / `fix:` / `docs:` / `refactor:` / `test:` / `chore:` / `ci:`）。
- 通用 skill 装到用户级（`C:\Users\chai\.dsh\skills\`）：`frontend-design`、`ui-ux-pro-max`，换项目还能用。
- 要推 `.github/workflows/*`，gh 登录态得带 `workflow` scope（`gh auth refresh` 走设备码授权）。

## 4. 数据库（基础设施先行）

1. 盘点 VPS：Docker、nginx、内存 / 磁盘（ora-vpn：Ubuntu 24.04，24GB，已有 Docker + nginx）。
2. 独立 compose 栈 `/opt/stacks/gift-agent-db`：`pgvector/pgvector:pg16`、容器 `gift-agent-db`、命名卷 `gift_agent_pgdata`、healthcheck、`restart: unless-stopped`。
3. 端口只绑 `127.0.0.1:5432:5432` 不对公网；建库 `gift_agent`、账号 `gift_app`，强随机密码只进两份 `.env`（600）。
4. 本地不装数据库：`scripts/db-tunnel.ps1` 把 `127.0.0.1:15432 → VPS 127.0.0.1:5432`（ssh `-N -L` + ServerAliveInterval）；`~/.ssh/config` 加 `ora-vpn` 别名；DBX 加连接 `gift-agent (ora-vpn)`。
5. 验收：`SELECT version()`、`vector` 扩展 1.0.0、asyncpg 读写成功、重启后数据还在、公网 5432 连不上。
6. 文件：`infra/db/compose.yaml`、`infra/db/.env.example`、`scripts/db-tunnel.ps1`。

## 5. 文档先行（写代码前写完）

| 文档 | 必须包含 |
|---|---|
| `README.md` | 一句话定位、特性、mermaid 架构图、技术栈表、仓库结构、本地开发 0–5、质量命令、路线图、贡献、文档、License |
| `ARCHITECTURE.md` | 定位 / 范围、架构图、关键选型决策、工作流、数据模型、API、评测、安全 |
| `docs/PLAN.md` | 阶段总览表（目标 / 交付 / 验收）、当前状态 checklist、M0 任务清单、待定事项 |
| `docs/CODING_STANDARDS.md` | 目录分层、数据库访问架构、命名、API 契约、前端约定、**质量门** |
| `docs/DESIGN_SYSTEM.md` | 设计原则、语义 token 全表、材质 / 圆角 / 字体 / 图标 / 组件 / 动效 / 可访问性 / 新增组件检查清单 |
| `docs/PONYTAIL_REVIEW.md` | 反过度工程规范：总原则、前端 / 后端规范、提交前删除清单、review 输出格式 |

写进规范、后面 review 才有依据的约定：

- 后端分层 `api → services → repositories → db`；路由不写 SQL；外部调用只在 `integrations/`。
- 数据库固定 `SQLAlchemy 2.0 async + psycopg 3 + Alembic`（选 psycopg 3：LangGraph 的 Postgres saver 也用它）；每次改表都要 migration，禁止 `create_all()`。
- 前后端契约：JSON snake_case、时间 ISO 8601 UTC、ID 是 UUID、金额整数元；改接口要后端 schema、`frontend/types/api.ts`、ARCHITECTURE 三处同改。
- 质量门固定：后端 `uv run ruff check .`、`ruff format --check .`、`mypy .`、`pytest`；前端 `pnpm lint`、`typecheck`、`test`、`build`、`verify:ui`。
- 文档同步：行为、接口、配置变化，同一个 PR 内改 README / ARCHITECTURE / PLAN。

## 6. 前端先做出可看的东西

- 栈：Next.js（App Router）+ TypeScript strict + Tailwind；pnpm 10；ESLint + Prettier + Vitest + RTL；`scripts/ui-smoke.mjs` 用本机 Chrome 冒烟（`pnpm verify:ui`）。
- 设计走 **Apple Liquid Glass 系统级设计**：亮 / 暗两套主题（next-themes，`data-theme` 挂 html，默认 system，localStorage 记住选择）；颜色只在 `app/globals.css` 的语义 token 里；统一 Lucide 线性图标；玻璃材质 `.glass-panel` / `.glass-card` / `.glass-pill`；连续圆角；44×44 点击区；`prefers-reduced-motion`。
- 签名交互「依据线」：理由里的原话下划线 → 悬停 / 聚焦连到画像字段的原话。
- 先用 mock 数据把页面、状态、交互做出来，再接真 SSE。
- `next.config.ts` 预加 `output: "standalone"`（给 Docker 用）。
- 用户说「要科技感」只改颜色会被打回——**整体设计**（对话框、图标、主题）都要重做；最后保留 Liquid Glass 并写成 DESIGN_SYSTEM.md，同时清掉试验遗留。
- 验证：`pnpm lint`、`typecheck`、`test`、`build`、`verify:ui`；375 / 1440 截图。

## 7. 后端（接口与数据）

- 栈：Python 3.12 + FastAPI + Pydantic v2；`uv`；ruff（行宽 100）/ mypy strict / pytest-asyncio。
- Windows 必需：`backend/run.py` 设 `SelectorEventLoop`（psycopg 异步驱动在 Windows 要它）；默认端口 **8001**。
- 目录：
  - `app/main.py`；`app/core/config.py`
  - `app/api/`（薄路由）：conversations、sse、admin、admin_llm、gifts、health、deps
  - `app/schemas/`：chat、gift、llm、admin、recipient、common
  - `app/db/`：models、session、base
  - `app/services/`：conversation、profile、web_coach、llm_flow、llm_providers、catalog、admin、prompts/
  - `app/integrations/`：llm、web_search、http
  - `backend/migrations/versions/`：0001_initial → 0002_llm_providers → 0003_web_search_coach
  - `backend/scripts/seed_gifts.py`、`data/gifts.seed.json`（51 条）
- API：`POST/GET /api/conversations`、`POST /api/conversations/{id}/messages`（SSE）、`GET /api/conversations/{id}`、`POST /api/conversations/{id}/recommendations`（SSE）、`GET /api/gifts`、`GET /health`。
- SSE 事件：`stage` / `token` / `recommendation` / `done` / `error` / 后来加的 `progress`。
- 管理端 `/admin` + `/api/admin/*`：`X-Admin-Token`（或 Bearer）；没配 `ADMIN_API_KEY` 返回 503、错 key 401；六个 tab：概览驾驶舱、礼物库、会话记录、推荐记录、收礼人档案、模型。
- 模型配置搬进后台：`llm_providers` 表（provider_id / base_url / api_protocol / api_key 只写 / models / default_model / extract_model / is_active）、`/api/admin/llm/*`（status、providers CRUD、activate、probe）；出参只给脱敏 `api_key_masked` 不给明文；`resolve_llm_runtime` 优先 active provider，`.env` 只作后备。
- 提示词：`app/services/prompts/__init__.py` 是唯一来源，**版本化常量**（extract-v2 / interview-v1 / coach-web-v2）；只填 `<profile>` / `<fields>` / `<web_results>` 占位符，不在节点里拼大段字符串。

## 8. AI 产品闭环（v0.2 送礼教练）

1. `POST .../messages` → SSE 流式回复：规则抽取 + LLM JSON 抽取画像 → 缺「关系 / 场合 / 预算 / 送礼目的」就追问。
2. 齐了 → `stage: ready`，**不自动生成**，出「生成礼物推荐」按钮；后来加：回「需要 / 好的 / 可以 / ok」等肯定答复也自动调生成。
3. 用户确认 → `POST .../recommendations`：**先联网搜索**（Firecrawl 免密 → Keenable 兜底）→ `web_coach` 把画像、原话、搜索结果填进 `WEB_COACH_SYSTEM` → 模型输出 `coach` 六段 + 3–5 条带 `source_url` 的礼物方向。
4. `coach` 六段：relationship_read / what_you_gain / how_to_give / script / if_not_met / boundaries。
5. 输出必须过 `validate_web_coach`：3–5 条、来源必须在搜索结果里、`evidence.quote` 原样在 reason 中、前 3 条至少 2 个品类、每品类 ≤2；不合规自动重试（3 次）。
6. 写库：`recommendations`（gift_name / category / price / reason / caution / evidence / source_title / source_url / source_snippet）+ `conversations.coach`；旧 `gifts` 礼物库只留管理页，不参与推荐。
7. 用户的原话：**「我这边更多的是预组装一些提示词，而不是用大模型穷举可能性」** —— prompt 预组装 + 模型只从候选里选 / 只引用搜索到的 URL。

## 9. 质量关 + review（不要省）

- 质量门照 `docs/CODING_STANDARDS.md` §4 跑。
- review 至少三轮：文档 vs 代码一致性 → 代码抽象复用 → `/ponytail-review` 只找过度工程（并写成 `docs/PONYTAIL_REVIEW.md` 执行规范）。
- 别家 AI 给的修复任务清单逐项改（`mask_api_key` 的 `sksk-` 前缀 bug、Prettier 3 个文件不过、筛选缺 ready/generating、`profile.py` 的「缺」误匹配、集成测试删开发库 provider 等）。
- 重构成果：`admin-console.tsx` 1859 → 376 行，拆 6 个 tab 面板 + `useAdminPage`；全仓净 −572 行；删旧推荐链 `recommendation.py`、`llm_flow.py` 旧函数等 legacy。
- 改完要**重启后端**（旧进程不加载新路由，曾出现 `/api/admin/recommendations` 404）；前端 dev 热更新。

## 10. CI/CD 与上线

1. Dockerfile：`backend/Dockerfile`（uv + python3.12-slim，启动 `alembic upgrade head && python run.py --host 0.0.0.0 --port 8001`）；`frontend/Dockerfile`（multi-stage，Next standalone）。
2. `deploy/compose.yaml`：backend（127.0.0.1:8001→8001，挂 `gift-agent-db_default` 外网）、frontend（127.0.0.1:8010→3000）。
3. `.github/workflows/deploy.yaml`：`push main` → `ubuntu-24.04-arm` → buildx 构建推 `ghcr.io/<owner>/gift-agent-{backend,frontend}`（`:latest` + `:${{ github.sha }}`）→ 把 compose 的 latest 换成 SHA → scp → `ssh deploy host sudo -n /usr/local/bin/app-deploy gift-agent /tmp/gift-agent-compose`。
4. GitHub secrets：`DEPLOY_SSH_KEY`（专用 ci-gift-agent 密钥对）、`DEPLOY_HOST`、`DEPLOY_USER`。**任何 IP、用户名都别写进 workflow / compose 注释**。
5. 服务器：`/opt/stacks/gift-agent/.env`（600）；公钥进 `deploy` 的 authorized_keys。
6. nginx 站点：`/api/`、`/health` → 8001，其余 → 8010；`nginx -t` + graceful reload。
7. DNS A 记录 `gift.989824.xyz → ora-vpn`；AllInSSL 工作流自动签发续期（`exec_type=auto`，每日 04:37）。
8. 验收：Actions 全绿 → 镜像 tag 是 commit SHA → `https://gift.989824.xyz/`、`/health`、`/admin` 都 200（HTTP 301 到 HTTPS）→ 证书 SAN 对、到期日 → 数据库迁移到 head。
9. **安全清理**：全仓搜 IP / 密码 / API key；`git filter-branch` 重写全历史 + 清 refs/reflog + gc → `--force-with-lease` 推送 → 删旧 Actions run。注意 force-push 的旧 SHA GitHub 可能还能直链访问，等 GC。
10. 把部署信息（域名、容器、证书、CI/CD 行）写进运维笔记。

## 11. 踩过的坑（速查）

| 现象 | 根因 | 处理 |
|---|---|---|
| SSE 不流式，最后一次性到达 | 本机 8000 端口被网络拦截层整段缓冲 | 后端默认端口改 **8001** |
| 生成推荐约 30 秒没结果 | Next dev rewrite 代理 30 秒断长连接 | `frontend/.env.local` 设 `NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8001` 直连 |
| Windows 异步 psycopg 出错 | 默认事件循环不支持 | `run.py` 设 `SelectorEventLoop` |
| 「获取可用模型」500 | `NO_PROXY` 含 `[::1]`，httpx InvalidURL 未捕获 | 全部 httpx `trust_env=False` + 捕获 `InvalidURL→400`，统一 `create_http_client` |
| 昨天配的模型提供商今天没了 | 集成测试先 delete 所有 provider | 先快照恢复 → 改成 savepoint 事务回滚隔离 |
| 还在追问「什么日子」（预设问题） | 模型 429 额度耗尽 → 静默降级规则版 | 换可用模型；默认模型选对；失败要可见 |
| 生成偶发超时 | `LLM_TIMEOUT_SECONDS=30` 不够 | 提到 90 |
| 来源是「《送》的拼音」词典页 | Bing 兜底质量差 | 搜索链改 Firecrawl → Keenable；提示词禁选词典释义 |
| 「白事」一直追问什么日子 | 固定场合枚举没有这一类 | 加 `condolence` 及口语关键词；白事不追问送礼目的 |
| 「成人礼」识别不了 | 固定枚举 10 个里没有 | 加 `coming_of_age`；**根治：`occasion` 规范码 + `occasion_text` 原文双字段，`gift_goal` 改自由文本** |
| 改完代码旧会话还缺「送礼目的」 | 旧快照 `gift_goal=null` 不会自己好 | `reconcile_profile`：从 `profile_fields` 线索回填，读会话时自愈 → ready |
| 改完页面没变化 | 后端进程还是旧的 / 缓存 | 重启后端；请求加 `cache: "no-store"` |
| 推 workflow 被拒 | gh token 没 workflow scope | `gh auth refresh` 设备码授权 |
| 服务器 IP 被推到公开仓库 | workflow 写死 IP | IP / 用户改 secrets + filter-branch 全历史抹掉 |
| `corepack enable` EPERM | 权限 | `npm install -g pnpm` |

## 12. 时间线（这次对话实际走的顺序）

| 时间（本地） | 会话 | 做了什么 |
|---|---|---|
| 12-18 17:56 起 | ab41e1b4 | 关联 GitHub → 装 skill → VPS 数据库 → 文档 → 前端 demo → 两轮 UI（科技感 → Liquid Glass 双主题）→ DESIGN_SYSTEM |
| 12-18 23:13 → 12-19 15:23 | 74e57808 | 后端 + /admin + LLM 接入 → 模型配置进后台 → 改 v0.2 送礼教练 |
| 12-19 15:12 → 22:26 | 59db23f9 | 启动项目 → 白事 → 生成失败排查 → 流式 / 进度 UX → 确认自动生成 → 来源 / 避雷 UI |
| 12-19 21:01 → 21:45 | cfab89ed | review（文档 vs 代码）→ 驾驶舱 → 推荐记录 / 收礼人档案 |
| 12-19 21:15 → 21:26 | f0b58319 | 修复任务清单（mask、格式化、筛选、profile 等） |
| 12-19 21:47 → 22:09 | 44ef43d1 | /ponytail-review → 写 docs/PONYTAIL_REVIEW.md |
| 12-19 22:00 → 22:37 | d5e4c6d6 | 按 ponytail 清单重构（−572 行）→ 重启 |
| 12-19 22:27 → 23:07 | f79411ef | 成人礼 / 送礼目的识别 → occasion_text 双字段 → reconcile |
| 12-19 23:08 → 23:36 | b2c31da8 | CI/CD、Docker、nginx、SSL → secrets → git 历史清理 |
