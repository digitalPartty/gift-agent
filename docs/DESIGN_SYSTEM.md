# Gift Agent 视觉与交互规范

> 参考 Apple 最新系统级设计语言（Liquid Glass，iOS 26 / macOS Tahoe 26 的材质、连续圆角、胶囊控件与层次），
> 为 gift-agent 定制的原创界面规范。适用于 [`frontend/`](../frontend/)。
> Token 的唯一实现位置：[`frontend/app/globals.css`](../frontend/app/globals.css)。

## 1. 设计原则

1. **系统级，不像营销页**：界面像系统自带应用——信息是主体，玻璃材质只是承载。
2. **两套主题同等重要**：亮 / 暗都由同一套语义 token 派生，组件不写死颜色。
3. **统一的形状语言**：大面板 28px 圆角，卡片 18–24px，控件胶囊化，按钮为圆形或胶囊。
4. **统一的图标**：`lucide-react` 线性图标，`strokeWidth` 1.8–2；不用 emoji 当图标。
5. **有意义的动效**：只用于状态变化（出现、依据线、输入反馈），尊重 `prefers-reduced-motion`。
6. **可访问性是底线**：对比度 ≥ 4.5:1、焦点可见、键盘可达、独立控件 ≥ 44×44px。

## 2. 主题

### 2.1 机制

- 使用 `next-themes`：`attribute="data-theme"` 挂在 `<html>` 上；`defaultTheme="system"`、`enableSystem`。
- 顶栏右侧的 `ThemeToggle`（太阳 / 月亮分段胶囊）手动切换 `light` / `dark`；选择写入 `localStorage` 的 `theme` 键，刷新后保持；`disableTransitionOnChange` 避免切换时闪烁。
- 未手动选择时跟随系统 `prefers-color-scheme`。
- 所有颜色只在 `globals.css` 的 `:root` 与 `:root[data-theme="dark"]` 中定义；组件只能引用语义 token。
- 新增组件必须同时在亮、暗两套主题下检查。

### 2.2 语义 token

| Token | 亮色 | 暗色 | 用途 |
|---|---|---|---|
| `--bg` | `#eef2fa` | `#05070f` | 页面底色 |
| `--wall-a/b/c` | 蓝 / 紫 / 粉柔和渐变 | 蓝 / 紫 / 青深色辉光 | 壁纸光斑 |
| `--fg` | `#1d1d1f` | `#f5f5f7` | 主文字 |
| `--fg-2` | `#47474f` | `#bcbcc6` | 次级正文 |
| `--fg-3` | `#62626c` | `#91919d` | 说明 / 占位 / 元信息 |
| `--accent` | `#0066cc` | `#4da3ff` | 文字、链接、匹配环、证据线 |
| `--accent-fill` | `#0071e3` | `#0a84ff` | 填充按钮、发送按钮 |
| `--accent-soft` | `rgb(0 102 204 / 0.12)` | `rgb(77 163 255 / 0.16)` | 选中 / 强调底色 |
| `--warn` | `#9a3d00` | `#ff9f0a` | 警告文字与图标（缺项、表单错误） |
| `--warn-soft` | `rgb(255 149 0 / 0.16)` | `rgb(255 159 10 / 0.16)` | 警告底色（缺项胶囊、表单错误） |
| `--caution` | `#7d4055` | `#f2a6b6` | 避雷提示文字与图标（柔和的莓紫色，避免与警告橙抢眼） |
| `--caution-soft` | `rgb(190 100 125 / 0.14)` | `rgb(242 140 160 / 0.16)` | 避雷胶囊底色 |
| `--green` | `#1b7a35` | `#30d158` | 「有据」徽章、在线点 |
| `--green-soft` | `rgb(52 199 89 / 0.16)` | `rgb(48 209 88 / 0.16)` | 「有据」徽章底色 |
| `--bubble-user` | `#0066cc` | `#0a6ad6` | 用户气泡（白字，对比度 ≥ 5:1） |

> 亮色 `--accent` 比 Apple 的 `#007AFF` 更深一点，是为了让 11–12px 的小字也达到 4.5:1；
> 填充按钮用 `--accent-fill`，不要拿 `--accent` 当按钮底色。深色主题的文字用 `--accent`（更亮），
> 填充按钮用 `--accent-fill`。

### 2.3 材质与层级

| 类 | 用途 | 关键属性 |
|---|---|---|
| `.app-wall` | 全屏固定壁纸 | 三层 radial-gradient 光斑 + `--bg` |
| `.glass-panel` | 对话区 / 提案区两块主面板 | `--glass`、`--glass-border`、顶部内高光、`--shadow-panel`、`blur(40px) saturate(180%)` |
| `.glass-card` | 画像字段、推荐卡、示例问题 | `--glass-card`、`--shadow-card`、`blur(22px)` |
| `.glass-pill` | 主题切换、新对话、元信息、输入框、建议 chip | `--glass-strong`、`--shadow-small`、`blur(24px)` |
| `.bubble` + `.bubble-agent` / `.bubble-user` | 对话气泡 | 半透明 agent 气泡；`--bubble-user` 实色用户气泡 |
| `.icon-tile` | App 图标、Agent 头像 | 蓝 → 紫渐变、内高光、蓝色投影 |
| `.ai-orb` | 空态 AI 光球 | 三色 radial-gradient + `blur(22px)` + 14s 缓慢漂移 |

规则：

- 组件里**不写死 hex**，只用语义 token 或 Tailwind 语义类（`text-fg`、`text-fg2`、`text-fg3`、`text-accent`、`bg-accent-fill`、`text-warn`、`text-green`）。
- 玻璃不要无限叠加：面板 → 卡片 → 胶囊最多三层；正文区域保持足够对比度。
- 壁纸要能在面板四周露出来，营造系统桌面感；不要用纯黑 / 纯白整块盖住。

### 2.4 圆角、间距、布局

| 元素 | 圆角 |
|---|---|
| 主玻璃面板 | `28px` |
| 推荐卡 | `24px` |
| 画像字段卡 / 示例问题 / 生成骨架 | `18–22px` |
| 避雷提示 | 胶囊标签（`warn-soft` 底 + `warn` 字），说明为 `fg2` 正文；上方细分隔线 `ring-track` |
| 对话气泡 | `20px`，靠头像一侧顶角 `6px` |
| 胶囊 / 圆形控件 | `9999px` |
| 图标瓦片 | `10–12px` |

- 页面边距：移动端 `12px`，`sm` `16px`，`lg` `24px`；面板间距 `12 / 16 / 20px`；顶栏高 `64px`。
- 提案内容最大宽度 `780px`；对话列宽 `38%`，`min 360px`、`max 460px`；两栏之间保留壁纸间隙。
- 移动端（`<1024px`）：单栏 + 玻璃分段控件「对话 / 提案」；推荐生成完成后自动切到「提案」；输入区固定在对话面板底部。

### 2.5 字体

- 系统字体栈优先：

  ```
  -apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display",
  "Segoe UI Variable", "Segoe UI", "PingFang SC", "Hiragino Sans GB",
  "Noto Sans SC Variable", "Microsoft YaHei", sans-serif
  ```

- 中文使用自托管的 `@fontsource-variable/noto-sans-sc`；不引外部运行时字体链接。
- 不再使用手写体、展示体或终端等宽字体；需要强调时用字重与字号。
- 字号：大标题 30–40px（空态 40–52px）、分区标题 15px、正文 14.5–15px、说明 12–13px、标签 11px。
- 字重：标题 600、强调 / 控件 500、正文 400；大标题 `tracking-[-0.03em] ~ -0.04em`。
- 正文行高约 1.6–1.75；标题约 1.15–1.2。

### 2.6 图标

- 统一使用 `lucide-react`，`strokeWidth` 1.8–2，圆角端点；尺寸 `14 / 16 / 18 / 20px`。
- App 图标：`Gift` 放在 `40px` 的 `.icon-tile` 中；Agent 头像：`Sparkles` 放在 `32px` 的 `.icon-tile` 中。
- 画像字段图标使用彩色瓦片（`32px`，圆角 `10px`）：关系 `Heart`、场合 `CalendarDays`、预算 `Wallet`、摄影 `Camera`、心愿 `Gift`、已有 `Aperture`、禁忌 `Ban`、城市漫步 `MapPin`；未知字段回退 `Sparkles`。
- 图标仅作装饰时 `aria-hidden="true"`；纯图标按钮必须有 `aria-label`。
- 不用 emoji 当图标。

### 2.7 组件规范

| 组件 | 规范 |
|---|---|
| `TopBar` | 高 `64px`；左侧 `icon-tile` 40px + 「Gift Agent」17px 600 + 「礼物提案」11px `fg3`；右侧：演示数据胶囊（≥sm）、`ThemeToggle`、新对话胶囊按钮（44px 高；移动端仅图标但保留 `aria-label="新对话"`） |
| `ThemeToggle` | `.glass-pill` 分段控件；太阳 / 月亮两个 `44×44px` 按钮；`aria-pressed` 表示当前主题 |
| 对话气泡 | Agent：头像 + 「Gift Agent」11px `fg3` + `.bubble-agent`；用户：右对齐 `.bubble-user` 蓝底白字；`max-width: 82%` |
| `Composer` | `.glass-pill` 胶囊，圆角 `26px`；聚焦时 `.composer-shell` 显示 accent 描边 + 3px 柔光环；textarea 最小高 `44px`；圆形发送按钮 `44px`，`bg-accent-fill`；Enter 发送、Shift+Enter 换行、兼容输入法组合 |
| 建议回复 | `.glass-pill` 胶囊，`min-height: 44px`，可换行；上方「可以这样回」+ Sparkles |
| 示例问题 | `.glass-card` 圆角 `22px`，整卡为按钮；Sparkles + 「试试这个例子」+ 文案 + 「发送这条示例 →」 |
| 提案头部 | `accent-soft` 的「礼物提案」胶囊；标题 30–40px 600；元信息为带图标的 `.glass-pill`（预算 `Wallet` / 日期 `CalendarDays`）；完成态显示绿色 `有据` 徽章（`BadgeCheck`） |
| 画像字段 | `.glass-card` 圆角 `18px`；彩色图标瓦片 + 标签 11px `fg3` + 值 15px 600 + 原话 12px `fg2`；依据激活时加 `.source-active`（accent 描边 + 柔光） |
| 推荐卡 | `.glass-card` 圆角 `24px`；分类 11px `fg3`；礼物名 19–21px 600；价格 14px 600；右上角 `MatchRing`；依据激活时加 `.card-active` |
| `MatchRing` | 52px SVG 环：轨道 `--ring-track`、进度 `--accent`、`stroke-width 4`、圆头；中间分数 12.5px 600；下方「匹配」10px；`role="img"` + `aria-label="匹配度 4.6 / 5"` |
| 避雷提示 | 卡内细分隔线（`ring-track`）下的一行：`caution-soft` 胶囊 + `ShieldAlert` 图标 + 11px 600 `text-caution`「避雷」，说明用 13px `text-fg2` 正文；不铺满整块底色，与标签胶囊同一形状语言 |
| 标签 | `accent-soft` 胶囊，`#tag`，11px 500 `text-accent` |
| 依据线 | 见 §2.8 |
| 空态 | `.ai-orb` 光球（`z-0`，文字 `z-10`）；`glass-pill` 眉题「等待你的第一条线索」；40–52px 大标题；三张带图标的槽位卡（给谁 / 什么日子 / 预算多少）；末尾箭头提示 |
| 状态 | `empty` / `interview`（缺项用 `warn-soft` 胶囊 + `CircleDashed`）/ `generating`（`LoaderCircle` 旋转 + 3 个骨架卡）/ `done`；critic 警告与错误态待 M0 补 |

### 2.8 依据线（签名交互）

- 每条画像线索保留「原话」，推荐理由里被礼物库字段支撑的短语用 `.evidence-phrase` 显示：accent 55% 下划线、`underline-offset 4px`。
- 悬停 / 键盘聚焦：显示 accent 柔底 + 实线下划线；点击可钉住，`Esc` 取消。
- 激活时从短语画一条 SVG 曲线到对应的「已知」字段卡（`.evidence-path`，`--accent`，2px，320ms 绘制）；若字段卡被滚出视口，则连到卡片内的「来自你的线索」行（`data-evidence-caption`），该行显示字段 `label · value`（如「兴趣 · 摄影」），不再重复原话。
- 推荐首次出现时自动展示第一条依据线一次：延迟 420ms，2600ms 后收起；`prefers-reduced-motion` 下不自动展示。
- 无障碍：按钮带 `aria-expanded` / `aria-controls`，说明行 `aria-hidden` 随状态切换。

### 2.9 动效

- 控件过渡 `160–200ms`；依据线 `320ms`；卡片入场 `520ms`（`cubic-bezier(0.22, 0.8, 0.24, 1)`，逐张延迟 90ms）；打字点 `1.2s`；AI 光球 `14s` 漂移。
- 不要用 glitch、扫描线、霓虹闪烁等夸张效果；动效服务于状态变化。
- `prefers-reduced-motion` 时：关闭 `animate-rise`、`typing-dot`、`ai-orb` 漂移、`evidence-path` 绘制，必要时用 `motion-reduce:animate-none`。

### 2.10 可访问性

- 对比度：两套主题的正文与说明文字 ≥ 4.5:1；已按 §2.2 的 token 校过。
- 键盘：所有可交互元素可 Tab 聚焦，`:focus-visible` 用 2px `--accent` 描边、offset 2px。
- 独立控件至少 `44×44px`；正文内联控件（依据短语）可随行高，但点击高度不低于 `24px` 且支持键盘 Enter / Space。
- 图标按钮必须有可访问名称；装饰图标 `aria-hidden`；`MatchRing` 用 `role="img"` + `aria-label`。
- 生成中 / 正在输入用 `aria-live` 或 `role="status"`；颜色不是唯一的信息载体（配图标与文字）。
- 移动端 390px 下无横向溢出；已通过 `pnpm verify:ui` 自动检查。

## 3. 新增组件检查清单

- [ ] 只用语义 token / Tailwind 语义类，没有写死 hex
- [ ] 亮、暗两套主题都看过，对比度 ≥ 4.5:1
- [ ] 使用系统字体栈；没有引入新的展示字体
- [ ] 图标来自 `lucide-react`，`strokeWidth` 1.8–2；图标按钮有 `aria-label`
- [ ] 圆角落在 §2.4 的尺度里（面板 28 / 卡片 18–24 / 胶囊 9999）
- [ ] 独立控件 ≥ 44×44px；键盘焦点可见；内联控件 ≥ 24px 且有键盘支持
- [ ] `prefers-reduced-motion` 下动效可用
- [ ] 375 / 390 / 1440 宽度下无溢出；`pnpm verify:ui` 通过（含主题切换）

## 4. 设计演进记录

- v0.1 早期：暖纸 + 霞鹜文楷 + 松烟/霜白/杏黄/朱砂/青瓷。
- 中间试验：深色「信号控制台」+ 网格 / 扫描线 / HUD 角标（已移除）。
- **当前（保留）**：Apple 系统级 Liquid Glass 风格 + 亮 / 暗双主题。旧的字体包（`lxgw-wenkai-webfont`）、旧 token（`ink` / `paper` / `apricot` / `vermilion` / `celadon` 等）与旧样式类均已从代码中移除；本文档与 `globals.css` 是唯一规范来源。
