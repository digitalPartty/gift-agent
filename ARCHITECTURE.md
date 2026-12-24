# Gift Agent 架构设计

> **v0.3 用户体系补充（2026-12-23）**：已实现邮箱 + 密码注册（一次性邀请码）、邮箱验证 / 找回密码、HttpOnly 会话、个人中心（我的对话 / 收藏夹 / 收礼人档案 / 模型与搜索配置）、对话与收礼人按 `user_id` 隔离、按用户授权平台模型 / 搜索资源。数据模型和接口约定见 [docs/USER_FEATURES.md](./docs/USER_FEATURES.md)。下文仍保留早期规划记录；与用户功能冲突处以该文档和现有代码为准。
>
> 项目代号：gift-agent（暂定名）
> 版本：v0.1（规划阶段）
> 最后更新：2026-12-19

## 1. 项目定位

一个对话式的送礼推荐智能体：通过多轮对话了解收礼人，检索并筛选候选礼物，给出带理由和避雷提示的推荐方案。

核心判断：送礼是**决策辅助**问题，不是商品搜索问题。用户缺的不是列表，而是"送什么既合适又不踩雷"的判断。

目标优先级：

1. **技术目标（首要）**：做一个有工程深度的 LangGraph 智能体项目，作为简历亮点。
2. **产品目标（次要）**：先跑通可用的体验，商业化验证后置。

### 1.1 v1 范围

**做：**

- 先跑通单一场景（如"送对象/朋友生日礼物"），关系和场合可扩展
- 对话式画像采集，信息不足时多轮追问
- 基于自建礼物库的检索、打分、推荐理由与避雷提示
- 流式聊天界面 + 结构化推荐卡片
- 评测集 + LLM-as-judge 评估

**不做（v1，历史记录；账号体系已在 v0.3 加入）：**

- 支付、电商下单
- 多智能体
- 大规模爬虫、实时价格与库存
- 移动端 App / 小程序

## 2. 总体架构

```mermaid
flowchart LR
    subgraph Client["Next.js 前端"]
        UI["聊天界面 + 推荐卡片"]
    end
    subgraph Server["FastAPI 后端"]
        API["API / SSE"]
        G["LangGraph 状态图"]
        R["检索与排序"]
    end
    subgraph Data["PostgreSQL 16 + pgvector"]
        T[("业务表<br/>gifts / recipients / gift_history")]
        CP[("LangGraph checkpoint")]
        ST[("LangGraph store")]
    end
    LLM["LLM API<br/>小模型 + 强模型"]
    OBS["LangSmith / Langfuse"]

    UI <-->|"HTTP + SSE"| API
    API --> G
    G --> R --> T
    G --> LLM
    G --> CP
    G --> ST
    G -.->|trace| OBS
```

| 层 | 技术 | 职责 |
|---|---|---|
| 前端 | Next.js（App Router）+ TypeScript + Tailwind | 对话交互、SSE 流式渲染、推荐卡片、档案页 |
| 后端 | Python 3.12 + FastAPI + Pydantic v2 | API、SSE、业务逻辑、图执行入口 |
| 编排 | LangGraph | 状态机、条件路由、checkpoint、重试回退 |
| 数据库 | PostgreSQL 16 + pgvector | 业务数据、向量检索、checkpoint、store |
| 数据访问 | SQLAlchemy 2.0 async + psycopg 3 + Alembic | 业务表 ORM、连接池、schema 迁移 |
| 模型 | OpenAI 兼容 API | 画像抽取、追问、排序、理由、评审 |
| 可观测 | LangSmith（或 Langfuse） | trace、token 成本、评测 |

### 2.1 关键选型决策

| 决策 | 选择 | 理由 | 未选 |
|---|---|---|---|
| 编排框架 | LangGraph（Python） | 需要带循环的状态机：条件边、checkpoint、interrupt、Store；与 Python 后端一致 | pi（TS 优先，栈不匹配）；手写状态机（无现成 checkpoint 与评测生态） |
| 短期记忆 | AsyncPostgresSaver（langgraph-checkpoint-postgres） | 与业务同库，按 thread_id 恢复 | MemorySaver（不持久）；Redis（多一个组件） |
| 长期记忆 | LangGraph Store 的 Postgres 实现 | 按 namespace 存收礼人档案，跨会话 | 自建 profile 表（也可作为业务视图共存） |
| 检索 | 先 SQL 标签过滤 + LLM 重排，二期加 pgvector | 几百条数据时确定性过滤更稳、更可解释 | 一开始就上向量混合检索（收益低、复杂度高） |
| 业务数据访问 | SQLAlchemy 2.0 async + psycopg 3 + Alembic | LangGraph 的 Postgres checkpointer/store 本就依赖 psycopg，业务 ORM 共用同一驱动；Alembic 管理迁移 | asyncpg（性能略好但多一套驱动）；手写 SQL（迁移与类型成本高） |
| 模型接入 | 小模型 + 强模型分级 | 抽取/追问用便宜模型，排序/理由/评审用强模型 | 全部用同一强模型（成本高） |
| 可观测 | LangSmith 起步 | 与 LangGraph 集成最省事 | Langfuse（可自托管，后期可选） |

## 3. Agent 设计

### 3.1 设计原则

1. 确定性的流程用代码写，模糊判断才交给模型。
2. 每一步结构化输出（Pydantic / JSON Schema）。
3. 推荐必须 grounded 在礼物库字段上，理由不能编造。
4. 单 agent + 工具 + 状态机，不做多智能体。
5. 有评测才能迭代。

### 3.2 状态定义

```python
from typing import Annotated, Literal
from typing_extensions import TypedDict
from langgraph.graph.message import add_messages

class GiftProfile(TypedDict, total=False):
    recipient_name: str | None
    relation: Literal["partner", "friend", "parent", "colleague", "other"] | None
    occasion: str | None              # 规范码（birthday / coming_of_age / condolence …）
    occasion_text: str | None          # 用户说的场合原文，枚举外的说法（谢师宴等）也保留
    budget_min: int | None
    budget_max: int | None
    interests: list[str]
    traits: list[str]
    already_has: list[str]
    taboos: list[str]
    gift_style: list[str]  # practical / experience / keepsake / creative
    gift_goal: str | None  # 这次送礼想达到的目的（自由文本）

class AgentState(TypedDict):
    messages: Annotated[list, add_messages]  # 对话历史
    profile: GiftProfile                     # 结构化收礼人画像
    missing_fields: list[str]                # 待补全字段
    candidates: list[dict]                   # 检索候选
    ranked: list[dict]                       # 打分排序结果
    recommendations: list[dict]              # 最终推荐
    critique: dict | None                    # 评审结果
    retry_count: int                         # 回退重试计数
    stage: str                               # 当前阶段（调试/前端展示用）
```

### 3.3 工作流

```mermaid
flowchart TD
    S((START)) --> E["extract_profile<br/>小模型抽取画像"]
    E --> C{"check_profile<br/>关键字段齐了吗?"}
    C -- 缺 --> I["interview<br/>生成下一个追问"] --> END1((END))
    C -- 齐 --> R["retrieve_candidates<br/>SQL 过滤候选"] --> K["rank_candidates<br/>LLM rubric 打分"]
    K --> P["compose<br/>理由 + 避雷"] --> X{"critic<br/>校验"}
    X -- 通过 --> F["finalize<br/>输出卡片"] --> END2((END))
    X -- "不通过 且 retry < 2" --> K
    X -- "不通过 且 retry >= 2" --> F
```

| 节点 | 职责 | 模型 |
|---|---|---|
| extract_profile | 从对话增量抽取并合并 GiftProfile | 小模型，结构化输出 |
| check_profile | 确定性检查关键字段：relation、occasion、budget | 无 |
| interview | 针对缺失字段生成一句自然追问 | 小模型 |
| retrieve_candidates | SQL 过滤：预算 / 关系 / 场合 / 标签 / 未送过 | 无 |
| rank_candidates | 按 rubric 打分，取 Top 3~5，保证多样性 | 强模型 |
| compose | 为每个推荐写理由 + 避雷提示 | 强模型 |
| critic | 校验预算 / 重复 / 合适性 / 理由是否有据 | 规则 + 强模型 |
| finalize | 组装输出、落库 | 无 |

### 3.4 多轮对话与恢复

- 一次用户消息 = 一次 `graph.astream(..., config={"configurable": {"thread_id": thread_id}})` 调用。
- `thread_id` 与 conversations 表一一对应。
- 每轮从 START 重新进入，checkpointer 自动恢复 messages、profile 等状态。
- `check_profile` 发现信息缺失时，走 interview 生成追问后直接 END，等用户下一条消息。
- 只有需要用户明确确认时才用 `interrupt()`（如预算超限、敏感场合），v1 可不用。

### 3.5 打分 Rubric

| 维度 | 权重 | 说明 |
|---|---|---|
| 相关性 relevance | 0.35 | 是否符合兴趣与画像 |
| 惊喜度 surprise | 0.20 | 是否"喜欢但舍不得买"，避免无聊礼物 |
| 场合与关系匹配 | 0.20 | suitable_relations / occasions 命中 |
| 预算匹配 | 0.15 | 落在预算区间内 |
| 风险 penalty | -0.10 | 禁忌、过敏、尺码、易踩雷 |

输出要求：每个候选 0–5 分 + 一句依据 + 是否违规；最终选 3–5 个，同品类不超过 2 个。

### 3.6 Critic 校验清单

确定性检查：

- [ ] 价格落在预算区间（容差 10%）
- [ ] 不在该收礼人的 gift_history 中
- [ ] relation / occasion 在可送范围内
- [ ] 每个理由中的商品属性都能在 gifts 表字段中找到依据（grounding）
- [ ] 多样性：Top 3 至少 2 个不同品类

LLM 评审：

- [ ] 场合 / 关系是否得体
- [ ] 是否可能触犯禁忌
- [ ] 语气是否自然、不生硬

不通过 → 带上 critique 反馈回到 rank_candidates 重排；`retry_count >= 2` 时保留最好结果并标注警告。

## 4. 数据模型

### 4.1 业务表

```sql
-- 用户（v1 可匿名设备 id，后续再接登录）
users (id uuid pk, created_at timestamptz)

-- 收礼人档案（长期记忆的业务视图）
recipients (
  id uuid pk,
  user_id uuid fk,
  name text,
  relation text,
  birthday date,
  profile jsonb,          -- 兴趣 / 禁忌 / 尺码 / 偏好
  created_at, updated_at
)

-- 礼物库
gifts (
  id uuid pk,
  name text not null,
  category text,
  price_min int, price_max int, currency text default 'CNY',
  description text,
  tags text[],
  suitable_relations text[],
  occasions text[],
  style text[],           -- practical / experience / keepsake / creative
  reason_hint text,       -- 可复用的推荐角度
  risk_notes text,        -- 避雷提示
  buy_url text, image_url text,
  is_active bool default true,
  embedding vector(1024), -- 二期
  created_at timestamptz
)

-- 送礼历史
gift_history (
  id uuid pk,
  recipient_id uuid fk,
  gift_id uuid fk null,
  occasion text,
  gifted_at date,
  feedback text,
  created_at timestamptz
)

-- 会话元数据
conversations (
  id uuid pk,
  user_id uuid fk,
  thread_id text unique not null,  -- = LangGraph thread_id
  recipient_id uuid null,
  title text,
  created_at, updated_at
)

-- 推荐结果
recommendations (
  id uuid pk,
  conversation_id uuid fk,
  gift_id uuid fk,
  reason text,
  caution text,
  scores jsonb,
  created_at timestamptz
)
```

LangGraph 自动创建的表：`checkpoints`、`checkpoint_writes`、`checkpoint_blobs`、`checkpoint_migrations`（由 `AsyncPostgresSaver.setup()` 创建）；`store`（由 `AsyncPostgresStore.setup()` 创建）。

索引：

- `gifts` 上对 `tags`、`suitable_relations`、`occasions` 建 GIN 索引
- `gifts` 上对 `price_min` / `price_max` 建 btree
- `gifts.embedding` 建 HNSW 索引（二期）
- `gift_history(recipient_id, gift_id)` 联合索引

### 4.2 记忆分层

> 当前 M0 落地的最小数据模型（`backend/app/db/models.py`，迁移 `backend/migrations/versions/0001_initial.py`）：`gifts.price` 用单个整数（暂不做价格区间）；新增 `gifts.keywords` 匹配关键词；`messages` 存聊天消息；`conversations` 另存 stage / profile_fields / missing / suggestions / follow_up_count；`recommendations` 存 gift_name / category / price / match_score / evidence / tags 快照（商品改价不影响历史卡片）。暂未建 users / gift_history / embedding，v1 尚无账号与登录。


| 层 | 载体 | 生命周期 | 内容 |
|---|---|---|---|
| 会话内 | LangGraph checkpointer | 单 thread | messages、profile、候选、critique |
| 长期 | LangGraph store | 跨会话 | 收礼人画像、偏好、禁忌、历史反馈 |
| 业务数据 | PostgreSQL 业务表 | 永久 | gifts、gift_history、recommendations |
| 语义 | pgvector | 二期 | 礼物 embedding |

Namespace 建议：`("recipient_profile", user_id, recipient_id)`、`("gift_history", recipient_id)`。

## 5. API 设计

> 当前实现（v0.2，2026-12-19）：以下接口已落地在 `backend/app/api/`（收礼人档案在管理端）。`POST /messages` 只做 SSE 对话：抽取画像 → 缺项追问 → 条件（关系、场合、预算、送礼目的）齐了停在 `ready`，**不自动出推荐**；用户点「生成礼物推荐」后调用 `POST /api/conversations/{id}/recommendations`，联网搜索 → LLM 产出 `coach`（六段送礼教练策略）+ 3–5 条带 `source.url` 的礼物方向，SSE 顺序为 `stage` → `recommendation`* → `done`。旧的 gifts 数据库礼物库保留在管理页但不再参与推荐。LangGraph 与 critic 尚未接入。后台管理接口见 §5.1。

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | /api/conversations | 新建会话，返回 conversation id 与 thread_id |
| POST | /api/conversations/{id}/messages | 发送消息，SSE 流式返回 |
| GET | /api/conversations/{id} | 会话详情 + 历史消息 |
| GET | /api/conversations | 会话列表 |
| GET/POST/PATCH | /api/admin/recipients | 收礼人档案 CRUD（管理端，见 §5.1） |
| GET | /api/gifts | 礼物库查询（管理 / 调试） |
| GET | /health | 健康检查 |
| POST | /api/conversations/{id}/recommendations | 用户确认后：联网搜索 + 送礼教练策略 + 带来源的礼物推荐（SSE） |

### 5.1 管理端 API

管理端接口统一前缀 `/api/admin`，需要 `X-Admin-Token: <ADMIN_API_KEY>`（或 `Authorization: Bearer <key>`）。未配置密钥时返回 503，密钥错误返回 401。管理页面在 `/admin`。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | /api/admin/stats | 概览：礼物 / 会话 / 消息 / 推荐 / 收礼人计数、Top5 推荐榜、最近会话 |
| GET/POST | /api/admin/gifts | 礼物库列表（q / category / is_active / 分页）、新增礼物 |
| GET/PATCH/DELETE | /api/admin/gifts/{id} | 详情 / 部分更新 / 删除（被推荐引用过的礼物改为下架，返回 204） |
| GET | /api/admin/conversations | 会话列表（q / stage / 分页） |
| GET/DELETE | /api/admin/conversations/{id} | 会话详情（画像 + 消息 + 推荐）/ 删除 |
| GET/POST/PATCH | /api/admin/recipients | 收礼人档案列表 / 新建 / 更新 |

### 5.2 预组装提示词、送礼教练与联网搜索（当前实现）

- `app/services/prompts/__init__.py` 是唯一提示词模板来源，版本化常量：`EXTRACT_SYSTEM`（extract-v2）、`INTERVIEW_SYSTEM`（interview-v1）、`WEB_COACH_SYSTEM`（coach-web-v3）。运行时把 `<existing_profile>/<known_fields>/<user_message>` 或 `<profile>/<fields>/<web_results>` 填进去，不在节点函数里拼大段字符串。
- 画像字段与抽取（当前实现）：场合是 `occasion` 规范码 + `occasion_text` 用户原文的双字段（枚举外的「谢师宴」等也保留，`missing_labels` 任一个有值即算齐）；`gift_goal` 是自由文本。`extract_profile` 规则抽取与 `extract_profile_with_llm` 叠加；LLM 返回未知枚举只忽略该值（场合原文转存 `occasion_text`），不再整包丢弃。`reconcile_profile` 在 LLM 合并、发消息、生成推荐、读取会话时从 `profile_fields` 的线索回填缺失的 profile 字段（relation / occasion / budget / name / gift_goal）；读到时如果缺项其实已齐，旧会话会被视作 `ready`。
- 普通对话 `POST /api/conversations/{id}/messages`：LLM / 规则抽取画像 → 缺 `给谁/什么日子/预算/送礼目的` 就追问 → 齐了就返回 `stage: "ready"` 和「生成礼物推荐」按钮，**绝不自动生成推荐**。
- 用户确认后 `POST /api/conversations/{id}/recommendations`：`build_search_queries` 按关系/场合/预算/目的组 2–3 个搜索词 → `app/integrations/web_search.py` 的 Firecrawl v2 免密搜索（失败抛 `WebSearchError`，SSE 返回 error）→ `web_coach.generate_web_coach` 让模型只引用 `<web_results>` 的 `source_url` → `validate_web_coach` 校验 3–5 条、来源必须在搜索结果里、`evidence.quote` 在 reason 中且逐字出自用户消息、价格在预算区间、不与禁忌/已有物品冲突、前 3 条至少 2 个品类、每品类≤2；不合规把原因回填给模型重试（3 次）→ `source_check.verify_drafts` 并发抓取来源页，按名称/价格/在售线索写入 `evidence.verification`（来源不可达或不匹配时标「参考方向，未核验价格」）→ 写 `recommendations`（`source_title/source_url/source_snippet`）和 `conversations.coach`。
- `coach` 六段：`relationship_read`（关系判断）、`what_you_gain`（送礼后可能带来什么）、`how_to_give`（怎么送更得体）、`script`（话术）、`if_not_met`（没达到预期怎么处理关系）、`boundaries`（分寸/合规）。提示词要求不承诺回报、不教行贿或施压。
- `WebSearch` 相关配置：`FIRECRAWL_API_KEY` 可选（留空走免密额度）、`WEB_SEARCH_TIMEOUT_SECONDS`；不需要第三方搜索 key。
### 5.3 模型配置管理（当前实现）

- 表 `llm_providers`：`provider_id`（唯一，创建后不可改）、`display_name`、`base_url`、`api_protocol`（目前仅 `openai-completions`）、`api_key`（只写，不随接口返回）、`models` JSONB、`default_model`、`extract_model`、`is_active`。
- 管理 API 均在 `/api/admin/llm` 下，走管理员鉴权：`GET /status`；`GET /providers`；`POST /providers`；`PATCH/DELETE /providers/{id}`；`POST /providers/{id}/activate`（同一时间只有一个 active）；`POST /probe`（用表单里的地址和密钥或已存 key，请求 `GET {base_url}/models`）。
- provider 出参只带 `api_key_set` 与 `api_key_masked`，不返回明文密钥。保存后的密钥只能在编辑时用「更换 API 密钥」整串替换。
- 运行时：`resolve_llm_runtime` 优先取 `is_active` 的 provider；没有则读 `.env` 后备；都没有则走规则版。字段变更下一次请求生效，不需要重启。
- 添加表单参考 DSH 的「设置 → 模型 → 添加模型提供商 → 自定义模型 API」模式：Provider ID、显示名称、基础 URL、API 协议、API 密钥、模型；支持获取可用模型、切换当前使用、编辑、删除。

SSE 事件类型：

| 事件 | 数据 |
|---|---|
| `token` | 文本增量 |
| `stage` | 当前节点 / 阶段 |
| `recommendation` | 结构化推荐卡片 |
| `done` | 结束 |
| `error` | 错误 |

推荐卡片结构示例：

```json
{
  "gift_id": "…",
  "name": "…",
  "price": 399,
  "reason": "…",
  "caution": "…",
  "scores": { "relevance": 4.5, "surprise": 4, "occasion": 5, "budget": 5 }
}
```

流式实现：`graph.astream(..., stream_mode=["updates", "messages"])` → FastAPI `StreamingResponse(media_type="text/event-stream")`。

## 6. 检索与推荐

> 下列 SQL 过滤 + 规则打分是旧版设计（gifts 表仍在管理页保留），v0.2 的生成流程已改为 §5.2 的联网搜索 + 送礼教练。

### 6.1 检索流程

1. **硬过滤（SQL）**：预算区间重叠、relation = ANY(suitable_relations)、occasion = ANY(occasions)、is_active、不在 gift_history 中。
2. **宽召回**：若候选 < 5，放宽标签条件（仅保留预算 + relation）。
3. **重排**：LLM 按 rubric 打分。
4. **多样性**：每品类最多 2 个。
5. **理由生成**：grounded 到候选字段。

### 6.2 向量检索（二期）

- 礼物 embedding 文本：name + category + description + tags + style
- 查询向量：profile 的 interests + traits + occasion 拼成一段
- 混合打分：0.5 × 标签命中 + 0.5 × cosine 相似度，HNSW 索引

## 7. 评测体系

### 7.1 评测集（当前实现）

`backend/evals/scenarios.json`：5 个带标准答案的场景（女儿成人礼、女友生日已有微单、上司白事、妈妈生日忌香水、老师谢师宴）。每个场景包含 `user_messages`、`profile`、`fields`、`search_results`（含 `page_text`）与 `candidates`（`expect: accept|reject` + 推荐内容），覆盖预算越界、禁忌/已有冲突、非逐字引文、价格未知、来源不支持等正反例。

### 7.2 指标与门槛（当前实现）

`backend/evals/run_eval.py` 对每个候选调用与线上相同的 `check_recommendation` 和 `check_source`，只对通过硬约束的“已交付”推荐统计：

| 指标 | 当前门槛 |
|---|---|
| `budget_compliance_rate` 预算合规率 | = 100% |
| `taboo_conflict_rate` 禁忌/已有冲突率 | = 0% |
| `source_support_rate` 来源支持率 | ≥ 90% |
| `price_hit_rate` 价格命中率 | ≥ 80% |
| `gold_rejection_recall` 应拒未拒召回 | = 100% |
| `false_reject_rate` 误拒率 | = 0% |

当前基线：delivered=13，source_support_rate=0.923，price_hit_rate=0.909，其余门槛均为 100%/0%。`.github/workflows/deploy.yaml` 的 `quality-gate` job 跑后端单元测试 + `evals/run_eval.py`，`build-deploy` 依赖它。

### 7.3 尚未接入

- LLM-as-judge、pairwise 对比、画像抽取准确率、平均追问轮数、延迟 / token 成本统计。
- 评测结果落盘（`evals/results/<date>.json`）与历史回归对比。

## 8. 可观测性与成本

- LangSmith：`LANGSMITH_TRACING=true`、`LANGSMITH_API_KEY`、`LANGSMITH_PROJECT=gift-agent`
- metadata：conversation_id、thread_id、node、model、prompt_version
- 统计：每轮 token in/out、成本、延迟；节点级明细
- 降本：小模型做抽取 / 追问，强模型仅用于 rank / compose / critic；prompt caching；截断历史；缓存 embedding

## 9. 安全与隐私

- 收礼人信息属个人数据：最小化收集，按 user_id 隔离
- trace 脱敏（mask PII），不记录 API key
- 用户输入视为数据而非指令（防 prompt injection）；不暴露任意工具
- 输出校验：JSON Schema；购买链接白名单 / 校验
- 限流 + 单用户每日调用上限

## 10. 仓库结构

```
gift-agent/
├── README.md
├── ARCHITECTURE.md
├── docker-compose.yml
├── .env.example
├── backend/
│   ├── pyproject.toml
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── api/
│   │   │   ├── conversations.py
│   │   │   ├── recipients.py
│   │   │   └── gifts.py
│   │   ├── graph/
│   │   │   ├── state.py
│   │   │   ├── builder.py
│   │   │   └── nodes/
│   │   │       ├── extract_profile.py
│   │   │       ├── check_profile.py
│   │   │       ├── interview.py
│   │   │       ├── retrieve.py
│   │   │       ├── rank.py
│   │   │       ├── compose.py
│   │   │       ├── critic.py
│   │   │       └── finalize.py
│   │   ├── db/
│   │   │   ├── session.py
│   │   │   ├── models.py
│   │   │   └── migrations/
│   │   ├── repositories/     # SQLAlchemy 查询（service 层调用）
│   │   ├── retrieval/
│   │   ├── services/
│   │   │   ├── llm.py
│   │   │   └── prompts/
│   │   └── schemas/
│   ├── evals/
│   │   ├── scenarios.yaml
│   │   └── run_eval.py
│   ├── scripts/
│   │   └── seed_gifts.py
│   └── tests/
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   └── package.json
└── data/
    └── gifts.seed.json
```

## 11. 里程碑

| 阶段 | 内容 | 验收 |
|---|---|---|
| M0 周末 | 骨架 + 对话画像 + 检索排序 + 理由 + 卡片 UI | 一次完整对话能给出 3 条带理由的推荐 |
| M1 | critic 回退、长期记忆、评测集 30 条 | 约束满足率 100%，有评测报告 |
| M2 | 部署上线、LangSmith、成本面板 | 公网可访问，trace 可展示 |
| M3 | 扩展场景、反馈闭环、pgvector 混合检索 | — |

### 周末两天排期

| 时间 | 任务 |
|---|---|
| 周六上午 | 仓库骨架，docker-compose 起 postgres + pgvector，建表，种子 60–100 条礼物 |
| 周六下午 | state + extract / check / interview + PostgresSaver，终端验证多轮追问 |
| 周日上午 | retrieve / rank / compose / critic，SSE 接口，前端聊天 + 卡片 |
| 周日下午 | 评测集 20–30 条 + judge，LangSmith，部署，README |

## 12. 风险与取舍

| 风险 | 应对 |
|---|---|
| 推荐模板化、千篇一律 | 数据带 reason_hint；rubric 加惊喜度；用评测对比 |
| 模型幻觉价格 / 商品 | 只从 gifts 表候选中选；grounding 校验 |
| 礼物库质量差 | 先人工整理 + 模型辅助打标，人工过一遍 |
| 多轮追问啰嗦 | 限制追问轮数 ≤ 3，每轮只问一个最关键字段 |
| LangGraph 概念多、学习成本 | 先只用一个图 + 一个循环；不用子图 / 多 agent |
| 中文全文检索弱 | 以标签过滤为主，二期向量检索；不上 zhparser |

## 13. 待定事项

- [ ] 模型供应商与具体型号（DeepSeek / Qwen / Claude / GPT）
- [ ] 部署平台
- [ ] 项目正式名称
- [ ] 是否做用户登录（v1 匿名设备 id）

## 参考

- [LangGraph 文档](https://docs.langchain.com/oss/python/langgraph/overview)
- [LangGraph Persistence](https://docs.langchain.com/oss/python/langgraph/persistence)
- [LangGraph Stores](https://docs.langchain.com/oss/python/langgraph/stores)
- [pi（earendil-works/pi）](https://github.com/earendil-works/pi)
