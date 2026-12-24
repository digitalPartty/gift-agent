# 用户功能实现约定

本文件记录 2026-12 用户功能的产品边界、数据模型和接口约定，供后端、前端和测试共同遵守。

## 已确定的产品规则

- 邮箱 + 密码注册；注册必须使用管理员生成的一次性邀请码。
- 必须登录后才能使用对话、礼物库、收藏、收礼人档案等用户功能。
- 注册后需完成邮箱验证；开发环境把验证/重置链接写日志并在响应里返回，后续接 SMTP。
- 个人中心包含：账号资料与密码、我的对话、收藏夹、收礼人档案、模型与搜索配置。
- 收藏夹同时支持“对话生成的礼物方向”和“管理后台礼物库”；收藏保存快照，不随对话删除消失。
- 收礼人档案从对话自动沉淀，可编辑、删除；新对话可选择一个档案带入画像；对话中的画像变化自动回写档案（最后写入为准）。
- 不提供自助注销；管理员可以禁用/恢复用户，数据保留。
- 头像不存文件，前端用昵称/邮箱首字母生成。
- 管理后台继续只认 `ADMIN_API_KEY`；普通用户账号没有管理员角色，不能进入后台。
- 迁移会创建一个占位初始用户 `owner@gift-agent.local`，并把现有全部对话和收礼人档案归到该用户；部署脚本负责设置其邮箱/密码。
- 管理员仍可查看全部用户的对话和收礼人档案。
- 用户可保存多个自有模型配置、多个自有搜索配置，并选择当前使用项；也可选择管理员授权的平台资源。
- 平台资源按资源类型授权：`platform_llm_enabled`、`platform_search_enabled`。授权只做开关，不做配额。
- 用户自有模型只支持 OpenAI 兼容接口（Base URL、API Key、模型名）。
- 用户自有搜索支持：Firecrawl、Tavily、Exa、Serper、博查 Bocha、SearXNG。
- 当前选中的模型或搜索失败时直接报错，不自动切换其他资源，不回退环境变量；例外：Firecrawl 留空 API Key 时保留原版公共搜索，失败回退 Keenable。
- 发起对话需要可用模型；生成推荐需要可用模型 + 可用搜索。缺什么拦住对应功能。
- 密钥加密存库，接口只返回脱敏结果；管理员也看不到明文。

## 数据模型

新增表：

- `users`：邮箱、密码哈希、昵称、邮箱验证时间、禁用状态、平台授权开关、当前模型/搜索选择（source + id）。
- `user_sessions`：会话 token 哈希、过期时间。
- `invite_codes`：一次性邀请码哈希、前缀、使用信息、撤销时间。
- `email_tokens`：邮箱验证/重置密码 token 哈希、用途、过期时间。
- `user_llm_configs`：用户自有 OpenAI 兼容模型配置。
- `user_search_configs`：用户自有搜索配置。
- `search_providers`：管理员维护的平台搜索资源。
- `favorites`：用户收藏，`target_type` 为 `recommendation` 或 `gift`，`snapshot` 保存展示快照。

修改表：

- `conversations.user_id`：非空、按用户隔离。
- `recipients.user_id`：非空、按用户隔离。
- `llm_providers.api_key`：加密存储；`is_active` 表示平台可用，不再代表“全站当前使用”。

## 认证接口

- `POST /api/auth/register`：`{email, password, display_name, invite_code}`，返回用户和开发模式验证链接。
- `POST /api/auth/login`：设置 HttpOnly 会话 Cookie；未验证邮箱/已禁用返回 403。
- `POST /api/auth/logout`：删除会话并清 Cookie。
- `GET /api/auth/me`：当前用户。
- `POST /api/auth/verify-email`：`{token}`。
- `POST /api/auth/resend-verification`：`{email}`。
- `POST /api/auth/forgot-password`：`{email}`，开发模式返回重置链接。
- `POST /api/auth/reset-password`：`{token, new_password}`。
- `POST /api/auth/change-password`：登录用户 `{current_password, new_password}`。

## 用户与个人中心接口

- `PATCH /api/me`：修改昵称；资料读取使用 `GET /api/auth/me`。
- `GET /api/conversations`：只返回当前用户对话；支持 `q`、`stage`。
- `POST /api/conversations`：`{title?, recipient_id?}`；指定档案时带入画像。
- `GET /api/conversations/{id}` / `DELETE /api/conversations/{id}`：仅限本人。
- `PATCH /api/conversations/{id}`：`{title}` 重命名。
- `POST /api/conversations/{id}/messages`、`POST /api/conversations/{id}/recommendations`：仅限本人。
- `GET /api/me/recipients`、`POST /api/me/recipients`、`PATCH /api/me/recipients/{id}`、`DELETE /api/me/recipients/{id}`。
- `GET /api/me/favorites`、`POST /api/me/favorites`（`{target_type, target_id}`）、`DELETE /api/me/favorites/{id}`。
- `GET /api/gifts`、`GET /api/gifts/{id}`：登录用户可浏览上架礼物。

## 资源接口

- `GET /api/me/resources`：自有配置、已授权平台资源、当前选择、授权状态、就绪状态。
- `GET /api/me/readiness`：`llm`、`search`、`chat_ready`、`recommendation_ready`。
- `POST/PATCH/DELETE /api/me/llm-configs[/{id}]`；`POST /api/me/llm-configs/{id}/activate`。
- `POST/PATCH/DELETE /api/me/search-configs[/{id}]`；`POST /api/me/search-configs/{id}/activate`。
- `POST /api/me/platform/llm/{provider_id}/activate`、`POST /api/me/platform/search/{provider_id}/activate`。
- `GET/POST /api/admin/search/providers`、`PATCH/DELETE /api/admin/search/providers/{id}`。

## 管理接口

- `GET /api/admin/users`、`PATCH /api/admin/users/{id}`：`is_disabled`、`platform_llm_enabled`、`platform_search_enabled`。
- `GET/POST /api/admin/invites`、`DELETE /api/admin/invites/{id}`。
- 现有 `/api/admin/conversations*`、`/api/admin/recipients*` 保持管理员查看全部数据。
- 现有 `/api/admin/llm/*` 保留；模型提供商可同时多个处于平台可用状态。

## 运行时约定

- `resolve_user_llm_runtime(session, settings, user)`：优先用户当前选择的资源；自有配置必须属于本人；平台资源必须已授权且平台启用。无可用资源返回 `None`。
- `resolve_user_search_runtime(session, settings, user)`：同上。
- `resolve_llm_runtime(session, settings)`：只保留给管理端状态/测试，不作为普通用户回退。
- 搜索调用使用 `SearchRuntime`；Firecrawl 留空 API Key 时走原版公共搜索并回退 Keenable，其他资源不回退。
- 用户接口遇到未登录返回 401；访问他人资源按 404 处理，避免泄露存在性。
