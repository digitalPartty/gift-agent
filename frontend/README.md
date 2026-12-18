# Gift Agent · Frontend

Next.js 16（App Router）+ TypeScript strict + Tailwind CSS 4 的对话式送礼推荐界面。

> 目前是**前端演示**：使用 `lib/mock-data.ts` / `lib/mock-chat.ts` 的 mock 数据，尚未接后端 SSE API。
> 设计方向与代码规范见仓库根目录的 [README.md](../README.md) 与 [docs/CODING_STANDARDS.md](../docs/CODING_STANDARDS.md)。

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
```

## 结构

```
app/          # 路由、layout、全局样式与设计 token
components/   # UI 组件（chat / brief / recommendation-card …）
hooks/        # use-gift-session：mock 对话状态机
lib/          # mock 数据、工具函数
types/        # API 数据类型（字段与后端 JSON 保持一致）
```
