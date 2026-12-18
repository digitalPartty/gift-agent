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

## 下一步

- [ ] 搭仓库骨架（backend / frontend / docker-compose）
- [ ] 建表并准备礼物种子数据
- [ ] 实现 LangGraph 工作流第一版
