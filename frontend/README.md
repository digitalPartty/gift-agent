# Gift Agent · Frontend

Next.js 16（App Router）+ TypeScript strict + Tailwind CSS 4 的对话式送礼推荐界面。

> 已接真实后端 SSE API：`hooks/use-gift-session.ts` 负责流式对话，`lib/api.ts` 统一处理 HTTP / SSE / 管理端请求。
> 管理后台在 `/admin`（`components/admin/`），凭 `ADMIN_API_KEY` 登录。本地需先启动 `backend/`（默认 `http://127.0.0.1:8001`，rewrites 代理 `/api/*`）。
> 视觉与交互规范见 [docs/DESIGN_SYSTEM.md](../docs/DESIGN_SYSTEM.md)，代码规范见 [docs/CODING_STANDARDS.md](../docs/CODING_STANDARDS.md)。
> 界面为 Apple Liquid Glass 风格，支持亮 / 暗两套主题（默认跟随系统，顶栏可切换）。

## 开发

```bash
pnpm install
pnpm dev
```

打开 http://localhost:3000 。

## 命令

```bash
pnpm dev          # 开发服务器
pnpm build        # 生产构建
pnpm start        # 启动生产构建
pnpm lint         # ESLint
pnpm typecheck    # tsc --noEmit
pnpm format       # Prettier 写入
pnpm format:check # Prettier 检查
pnpm test         # Vitest
pnpm verify:ui    # Playwright 冒烟（需先运行 pnpm dev 与后端；读 ../.env 的 ADMIN_API_KEY）
```

## 结构

```
app/          # 路由、layout、全局样式与设计 token
components/   # UI 组件（chat / brief / recommendation-card / theme-toggle …）
hooks/        # use-gift-session（SSE 会话状态机）、use-mounted
lib/          # api.ts（HTTP/SSE/admin）、reason、utils、mock 数据（仅示例）
components/admin/ # /admin 管理后台（概览 / 礼物库 / 会话记录）
scripts/      # ui-smoke.mjs（桌面 + 移动端 + 双主题冒烟）
types/        # API 数据类型（字段与后端 JSON 保持一致）
```
