# Gift Agent 开发计划

> 更新：2026-12-18 · 对应 [ARCHITECTURE.md](../ARCHITECTURE.md) v0.1

## 1. 目标

v1 做一个能完整演示的对话式送礼推荐智能体：一次对话从模糊需求走到 3–5 条有理由、有避雷的推荐，并有可重复的评测和上线链路。

范围以 [ARCHITECTURE.md](../ARCHITECTURE.md) §1.1 为准。v1 不做：支付 / 账号 / 下单、多智能体、大规模爬虫、移动端 App。

## 2. 阶段总览

| 阶段 | 目标 | 主要交付 | 验收 |
|---|---|---|---|
| 0 · 基础设施 | 数据库与文档就绪 | VPS PostgreSQL 16 + pgvector、SSH 隧道、README / 架构 / 规范 / 计划 | 本地经隧道可读写 DB；文档齐全 |
| 1 · M0 最小闭环 | 一次完整对话给出推荐 | 后端骨架、表结构与种子数据、LangGraph 工作流、SSE API、聊天 + 推荐卡片 UI | 一次对话 ≤3 次追问 → 3–5 条带理由和避雷的推荐 |
| 2 · M1 质量 | 可信、可回归 | critic 重试、长期记忆、档案 CRUD、评测集 30 条、LLM-as-judge、CI 跑测试 | 约束满足 100%，画像抽取 ≥90%，理由有据 ≥95% |
| 3 · M2 上线 | 公网可用 + CI/CD | 容器化、VPS compose、nginx HTTPS、GitHub Actions 部署、LangSmith、成本面板 | push main 自动部署；公网可访问；trace 可展示 |
| 4 · M3 扩展 | 更聪明、更广 | 扩展场景、反馈闭环、pgvector 混合检索 | 按新场景评测通过 |

## 3. 当前状态（2026-12-18）

已完成：

- [x] GitHub 仓库与本地关联，`main` 分支
- [x] ora-vpn 上的 `gift-agent-db`：PostgreSQL 16.16 + vector 1.0.0，仅监听 `127.0.0.1:5432`，独立 volume `gift_agent_pgdata`
- [x] 本机 SSH 隧道（`scripts/db-tunnel.ps1`，本地 15432）与 DBX 连接，Python 读写验证通过
- [x] [README](../README.md)、[ARCHITECTURE](../ARCHITECTURE.md)、[代码规范](./CODING_STANDARDS.md)、本计划
- [x] 前端演示（`frontend/`）：Next.js 16 + Tailwind 4，对话 + 礼物提案双栏、「依据线」交互、新对话脚本流程、移动端切换（mock 数据）

下一步：M0 后端骨架。

## 4. M0 任务清单（最小闭环）

### 4.1 工程骨架

- [ ] `backend/`：uv + `pyproject.toml`，FastAPI app，`/health`，pydantic-settings 配置
- [ ] `backend/`：SQLAlchemy 2.0 async + psycopg 3 引擎 / 会话，Alembic 初始化
- [ ] `backend/`：ruff / mypy / pytest 配置，基础测试
- [x] `frontend/`：Next.js App Router + TS strict + Tailwind，ESLint / Prettier，pnpm，Vitest + Playwright 冒烟
- [x] 根目录：`.editorconfig`、`.env.example` 更新、README 命令对齐

### 4.2 数据层

- [ ] 迁移建表：users / recipients / gifts / gift_history / conversations / recommendations
- [ ] 启用 `vector` 扩展（已启用）；二期 `gifts.embedding vector(1024)` 字段可空
- [ ] 种子脚本 + `data/gifts.seed.json`（60–100 条礼物）
- [ ] LangGraph `AsyncPostgresSaver.setup()` / `AsyncPostgresStore.setup()` 一次性初始化脚本
- [ ] GIN / btree 索引

### 4.3 Agent 工作流

- [ ] `AgentState` 与 `GiftProfile`（Pydantic / TypedDict）
- [ ] 节点：extract_profile → check_profile → interview / retrieve_candidates → rank_candidates → compose → critic → finalize
- [ ] 条件路由与 retry_count；thread_id 多轮恢复
- [ ] prompt 版本化，结构化输出（Pydantic / JSON Schema）

### 4.4 API

- [ ] POST `/api/conversations`、GET `/api/conversations`、GET `/api/conversations/{id}`
- [ ] POST `/api/conversations/{id}/messages`（SSE：token / stage / recommendation / done / error）
- [ ] GET/POST/PATCH `/api/recipients`、GET `/api/gifts`、GET `/health`

### 4.5 前端

- [x] 设计系统落地：Apple 系统级 Liquid Glass 风格（玻璃材质 / 连续圆角 / 胶囊控件 / 统一 Lucide 图标）；亮 / 暗两套主题可切换并跟随系统；「依据线」签名交互（规范见 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)）
- [x] 对话页：消息流、输入框、mock 对话流程（SSE 流式待接后端）
- [x] 礼物提案栏：画像字段、推荐卡片（理由 + 避雷 + 匹配分）、依据线交互
- [x] 空态 / 追问 / 生成中 / 完成 状态
- [ ] critic 警告 / 错误状态
- [x] 移动端单栏 + 「对话 / 提案」切换
- [ ] 收礼人档案页、历史会话列表

### 4.6 验收

- [ ] 从一句模糊需求开始，完整走通一次对话，给出 3–5 条推荐
- [ ] 每条推荐都有 grounded 理由和避雷提示
- [ ] 预算 / 关系 / 场合约束 100% 满足（人工用例）
- [ ] 本机不装 PostgreSQL 服务，经隧道完成全部验证
- [ ] lint / typecheck / test 通过

## 5. M1 任务（质量与记忆）

- [ ] critic 不通过 → 带反馈重排，最多 2 次；超限保留最优并标注
- [ ] 长期记忆：LangGraph Store 存收礼人档案 / 历史反馈
- [ ] 收礼人档案页 CRUD 与 conversations 绑定
- [ ] `evals/scenarios.yaml` 30 条 + `run_eval.py`
- [ ] LLM-as-judge 固定 rubric / 模型版本，结果落 `evals/results/<date>.json`
- [ ] GitHub Actions CI：ruff / mypy / pytest / 前端 lint / typecheck
- [ ] 指标达标：约束满足 100%，画像抽取 ≥90%，相关性 ≥4.0，理由有据 ≥95%，避雷 100%，多样性 ≥0.6，平均追问 ≤3

## 6. M2 任务（上线 + CI/CD）

- [ ] backend Dockerfile；frontend Dockerfile（standalone）
- [ ] VPS `/opt/stacks/gift-agent/` compose：api + frontend + 现有 gift-agent-db（Docker 内网，不经隧道）
- [ ] nginx 443 反代（HTTPS，域名待定）
- [ ] GitHub Actions：main 分支 → build 镜像 → push（GHCR）→ SSH 部署；secrets 不进仓库
- [ ] LangSmith 接入（LANGSMITH_TRACING / API_KEY / PROJECT）
- [ ] token / 延迟 / 成本统计；备份 pg_dump + 恢复演练
- [ ] 验收：push main 自动部署，公网可访问，trace 可展示

## 7. M3 任务（扩展）

- [ ] 更多关系 / 场合场景
- [ ] 用户反馈闭环（推荐后反馈 → gift_history / 偏好）
- [ ] pgvector 混合检索：0.5 × 标签命中 + 0.5 × cosine，HNSW
- [ ] 评测集扩容

## 8. 待定事项

- [ ] 模型供应商与型号（DeepSeek / Qwen / Claude / GPT）
- [ ] 项目正式名称
- [ ] 是否做登录（v1 匿名设备 id）
- [ ] 域名与部署平台（VPS 已确定 ora-vpn）
- [ ] 开源许可证
