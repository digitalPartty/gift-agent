# Gift Agent 代码规范

> 适用于 `backend/` 与 `frontend/`。新增约定先改本文档。

复杂度控制与删减要求见 [Ponytail 代码精简规范](./PONYTAIL_REVIEW.md)，每次实现和 review 都必须遵守。

## 0. 通用约定

- **语言**：标识符、注释、commit message 用英文；文档与 UI 文案用中文。
- **格式**：UTF-8、LF、文件末尾留空行；见根目录 `.editorconfig`。
- **提交信息**：Conventional Commits。示例：`feat(api): add conversation creation endpoint`、`fix(graph): handle missing budget`。常用 type：`feat` / `fix` / `docs` / `refactor` / `test` / `chore` / `ci` / `perf`。
- **分支与 PR**：主干开发，短分支：`feat/...`、`fix/...`、`docs/...`、`chore/...`。PR 描述写清「改了什么 / 为什么 / 怎么验证」。
- **Secrets**：绝不提交 `.env`、密钥、token。新增环境变量时同步更新 `.env.example`。日志里不打印密码、API key、收礼人 PII。
- **依赖**：能不加就不加；新增依赖需在 PR 里说明用途；lockfile 一并提交。
- **文档同步**：行为、接口、配置变化时，同一个 PR 内更新 README / ARCHITECTURE / PLAN。

## 1. 后端（Python / FastAPI）

### 1.1 工具链

- Python 3.12，依赖与虚拟环境统一用 **uv**，`pyproject.toml` 是唯一配置源。
- **ruff** 同时负责 lint 与 format，行宽 100，规则集 `E,F,I,B,UP,SIM,ASYNC,RUF`。
- **mypy** 做类型检查（`strict = true`，pydantic 插件）。
- **pytest** + pytest-asyncio 做测试。
- 目标配置（M0 落地到 `backend/pyproject.toml`）：

  ```toml
  [tool.ruff]
  line-length = 100
  target-version = "py312"

  [tool.ruff.lint]
  select = ["E", "F", "I", "B", "UP", "SIM", "ASYNC", "RUF"]

  [tool.mypy]
  python_version = "3.12"
  strict = true
  plugins = ["pydantic.mypy"]
  ```

### 1.2 目录与分层

```
backend/app/
├── main.py            # FastAPI 实例、路由注册、生命周期
├── core/              # 配置、日志等横切关注
├── api/               # 路由与依赖（薄层）
├── schemas/           # Pydantic 请求 / 响应
├── services/          # 业务逻辑与事务边界
├── repositories/      # 数据访问（SQLAlchemy）
├── db/                # engine、session、ORM models
├── graph/             # LangGraph state / builder / nodes
├── retrieval/         # 检索与排序
└── integrations/      # LLM、LangSmith 等外部适配
```

依赖方向固定：`api → services → repositories → db`；`graph/nodes → services`。

- 路由里不写 SQL、不写业务逻辑；
- services / repositories 里不 import FastAPI；
- 外部服务调用只出现在 `integrations/`；
- 分层之间通过明确的类型传参，不传裸 `dict` 满街跑。

### 1.3 数据库访问架构

**选型：SQLAlchemy 2.0 async ORM + psycopg 3 + Alembic。**

选 psycopg 3 的原因：LangGraph 的 `AsyncPostgresSaver` / `AsyncPostgresStore` 本来就依赖 `psycopg`（3.x）；业务 ORM 也用同一个驱动，只维护一套驱动、一种连接模型。asyncpg 性能略好，但多一个驱动不划算。

- **ORM**：SQLAlchemy 2.0 声明式（`DeclarativeBase`、`Mapped`、`mapped_column`），URL 形如 `postgresql+psycopg://user:pass@host:port/db`。
- **Engine / Session**：应用启动时（lifespan）创建一次 `create_async_engine`，开 `pool_pre_ping=True`、`pool_recycle=1800`，合理设置 `pool_size` / `max_overflow`；`async_sessionmaker(expire_on_commit=False)`。
- **会话生命周期**：每个请求一个 `AsyncSession`，通过 `Depends(get_session)` 注入；事务边界放在 service 层（`async with session.begin()`）；异常回滚；不要全局共享 session，不要在并发 task 间复用 session。
- **迁移**：只通过 Alembic 改表结构；每次 schema 改动都必须带 migration；禁止在应用启动时用 `Base.metadata.create_all()`。migration 要能 review、尽量可回滚。
- **模型与 schema 分离**：ORM models 在 `app/db/models/`，Pydantic schemas 在 `app/schemas/`；API 不直接返回 ORM 对象。
- **查询**：用 2.0 风格 `select()`；参数化，禁止字符串拼接 SQL；异步下禁止隐式 lazy load，显式 `selectinload` / join；列表接口必须分页；注意 N+1。
- **原生 SQL**：只在 ORM 表达不了时使用（如 pgvector 的向量运算），用 `text()` + 绑定参数，放在 `repositories/` 或 `retrieval/`。
- **命名**：表名复数 snake_case（`gifts`）；列名 snake_case；ORM 类单数 PascalCase（`Gift`）；索引 `ix_<table>_<col>`、唯一约束 `uq_<...>`、外键 `fk_<...>`。
- **类型约定**：主键 UUID；时间 `timestamptz`（UTC）；金额用整数（元），不用浮点。
- **LangGraph 持久化**：`AsyncPostgresSaver` / `AsyncPostgresStore` 用 psycopg 连接池，与业务表同一个库（`gift_agent`）。`setup()` 只在显式初始化脚本里跑（`scripts/init_langgraph.py`），不要在 import 或应用启动时自动跑。`thread_id` 与 `conversations.thread_id` 一一对应；业务代码不直接查 checkpoint 表。
- **连接串**：来自 `DATABASE_URL` 环境变量（pydantic-settings 读取）。本地开发指向隧道 `127.0.0.1:15432`；上线后后端与 DB 走 Docker 内网主机名。密码只放 `.env`。

### 1.4 Python 风格

- 所有函数带类型标注；避免 `Any`，不确定时用 `unknown` 式的显式类型 / `Protocol`。
- 命名按 PEP 8；函数用动词；布尔用 `is_` / `has_` / `can_`。
- Pydantic v2：读 ORM 的 schema 用 `ConfigDict(from_attributes=True)`；业务约束用 validator。
- async：async 函数里不能有阻塞 I/O；阻塞库用 `asyncio.to_thread`；所有外部调用设超时；`httpx.AsyncClient` 复用。
- 错误处理：领域异常定义在 services；全局 exception handler 映射成 HTTP 响应；禁止裸 `except`；不把堆栈和内部细节返回给客户端。
- 日志：用标准 `logging`（结构化字段），禁止 `print`；带 `request_id` / `conversation_id`；不记录 PII、密钥。
- 配置：统一用 pydantic-settings 的 `Settings`，不在各处散落 `os.getenv`。
- import：标准库 → 第三方 → 本项目（`app.xxx` 绝对导入），交给 ruff isort。
- 注释：只写「为什么」；TODO 必须带上下文。
- Prompt：放 `app/services/prompts/` 并版本化；结构化输出用 Pydantic / JSON Schema；不在节点函数里拼大段字符串。
- 测试：`tests/` 镜像 `app/` 结构；单元测试不连网络 / DB；集成测试标 `@pytest.mark.integration`；fixture 放 `conftest.py`；每个 bug fix 带回归测试。

### 1.5 API 约定

- 路径统一 `/api/...`；JSON 字段 snake_case（与后端一致）；时间 ISO 8601 UTC；ID 用 UUID 字符串。
- 路由声明明确的 `response_model`；用对状态码；错误体沿用 FastAPI 的 `{"detail": ...}`。
- SSE 事件：`event: token | stage | recommendation | done | error`，`data:` 为 JSON；不发送敏感字段。
- 不兼容的字段改动必须同步前端并更新 ARCHITECTURE.md。

## 2. 前端（Next.js / TypeScript）

### 2.1 工具链

- Next.js 16（App Router，锁定版本）、React 19、TypeScript `strict: true`、Tailwind CSS 4。
- 包管理器 **pnpm 10**（`corepack enable`；corepack 无写权限时用 `npm install -g pnpm`），lockfile 提交；Node 22+。
- ESLint 10（flat config，`next/core-web-vitals` + TypeScript）+ Prettier（`prettier-plugin-tailwindcss`）。
- 命令：`pnpm lint`、`pnpm typecheck`、`pnpm format:check`、`pnpm test`、`pnpm build`；UI 冒烟 `pnpm verify:ui`（需先 `pnpm dev`）。
- 禁止 `any`；外部输入用 `unknown` + 类型守卫（必要时 Zod）；不用 `@ts-ignore`，不得已用 `@ts-expect-error` 并写原因。

### 2.2 目录结构

```
frontend/
├── app/                 # 路由、layout、page（Next.js 约定）
│   └── globals.css      # 设计 token（CSS variables）+ Tailwind 主题
├── components/          # ui/ 基础组件；其余按功能放
├── hooks/               # 自定义 hooks（如 use-chat-stream.ts）
├── lib/                 # api client、SSE 解析、格式化等
├── types/               # API 类型（字段与后端 JSON 一致）
├── scripts/             # ui-smoke.mjs 等开发脚本
├── public/
└── e2e/                 # 端到端测试（后续）
```

### 2.3 组件与数据

- 视觉、材质、圆角、图标与主题 token 的完整规范见 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)；本节只列与编码相关的约束。
- **Server Components 优先**；只在需要状态 / 事件 / 浏览器 API 时用 `"use client"`，并尽量放在叶子组件。
- 数据获取尽量在服务端；客户端请求统一走 `lib/api.ts`；SSE 封装在 `hooks/use-chat-stream.ts`，不散落在组件里。
- 组件文件名 PascalCase 且与组件同名（`RecommendationCard.tsx`）；组件用命名导出，只有 Next.js 路由文件用 default export。
- props 必须有类型（`XxxProps`）；hooks 命名 `useXxx`，文件 kebab-case（`use-chat-stream.ts`）。
- 样式：Tailwind 工具类 + CSS 变量设计 token；组件里不写死 hex；条件类名用 `cn()`（clsx + tailwind-merge）；除动态值外不用 inline style。
- 字体：系统字体栈（`-apple-system` / SF Pro / PingFang SC）优先，中文用自托管的 `@fontsource-variable/noto-sans-sc`，等宽用系统 `ui-monospace`；不引外部运行时字体链接。
- 主题：亮 / 暗两套主题，用 `next-themes` 切换（`data-theme` 挂在 `<html>`，默认跟随系统、localStorage 持久化）。颜色只能用 `app/globals.css` 的语义 token（`fg` / `fg2` / `fg3` / `accent` / `accent-fill` / `warn` / `green`），不要写死 hex；新组件必须同时检查亮、暗两种主题。
- 图标统一用 `lucide-react`（`strokeWidth` 1.8–2），不用 emoji；图标按钮必须有可访问名称。
- 状态：本地 state → URL 参数 → 服务端数据；不引入全局状态库，除非确有必要；能推导的状态不要另存一份。
- API 类型集中放 `types/api.ts`，字段保持 snake_case，与后端一致，不做无谓转换；时间用 ISO 字符串。

### 2.4 可访问性与体验

- 语义化 HTML；表单控件必须有 label；图标按钮必须有可访问名称。
- 键盘可达；`:focus-visible` 必须可见；颜色对比度 ≥ 4.5:1（小字同样适用）。
- 独立按钮 / 控件至少 44×44px；正文内联控件（如「依据」短语）可随行高，但点击高度不低于 24px，且必须支持键盘聚焦与 Enter / Space 触发。
- 两套主题都需对比度 ≥ 4.5:1；次要文字用 `text-fg2` / `text-fg3`；`accent` 用于文字与链接，`accent-fill` 用于填充按钮。
- 尊重 `prefers-reduced-motion`；动效服务于信息，不做无意义动画。
- 每个异步视图都要有 loading / empty / error 三种状态；错误文案说清「发生了什么、怎么继续」。
- 按钮文案用动词，并与结果保持一致（「发送」→「已发送」）；全站术语统一。
- 图标用 SVG（Lucide 等），不用 emoji 当图标；图片用 `next/image` 并写 alt。
- 响应式：mobile-first，至少检查 375 / 768 / 1024 / 1440 四个宽度。

### 2.5 测试

- Vitest + React Testing Library 测逻辑与组件；`scripts/ui-smoke.mjs` 用本机 Chrome 做关键流程冒烟（`pnpm verify:ui`，无需下载浏览器）。
- 组件测试与组件同目录 `*.test.tsx`；e2e 放 `e2e/`。
- 修 bug 时补回归测试；不要为了覆盖率写无断言测试。

## 3. 前后端契约

- JSON 字段 snake_case；时间 ISO 8601 UTC；ID 为 UUID 字符串；金额为整数（元）。
- SSE 事件类型以 ARCHITECTURE.md §5 为准。
- 改接口时：后端 schemas、前端 `types/api.ts`、ARCHITECTURE.md 在同一个 PR 里一起改。

## 4. 质量门

合并前必须通过：

- **后端**：`uv run ruff check .`、`uv run ruff format --check .`、`uv run mypy .`、`uv run pytest`
- **前端**：`pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm verify:ui`（dev server 运行时）

另外：

- 新增行为有测试或写明验证步骤；UI 改动附 375 / 1440 截图或操作步骤；
- 没有注释掉的代码和死代码；没有提交密钥；
- 文档（README / ARCHITECTURE / PLAN）已同步。
