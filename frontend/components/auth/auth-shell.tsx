"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Gift, Heart, LoaderCircle, MessageCircle, ScanSearch } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

const HIGHLIGHTS = [
  {
    icon: MessageCircle,
    title: "把线索聊清楚",
    description: "从关系、场合到预算与禁忌，慢慢说就好。",
  },
  {
    icon: ScanSearch,
    title: "每个方向都有依据",
    description: "结合真实搜索来源，再给出匹配理由与避雷。",
  },
  {
    icon: Heart,
    title: "把好方向留下来",
    description: "收藏提案、收礼人档案，下次不用从头说起。",
  },
];

export function PageLoading({ message = "正在加载…" }: { message?: string }) {
  return (
    <div className="relative flex min-h-dvh items-center justify-center px-4 text-fg">
      <div aria-hidden="true" className="app-wall" />
      <div
        role="status"
        aria-live="polite"
        className="glass-panel flex items-center gap-2.5 rounded-full px-5 py-3 text-[13px] font-medium text-fg2"
      >
        <LoaderCircle
          className="size-4 animate-spin text-accent motion-reduce:animate-none"
          strokeWidth={2}
          aria-hidden="true"
        />
        {message}
      </div>
    </div>
  );
}

export function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="relative min-h-dvh overflow-hidden text-fg">
      <div aria-hidden="true" className="app-wall" />
      <header className="relative z-10 mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Gift Agent 首页"
          className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <span className="icon-tile size-10 shrink-0 rounded-[12px]">
            <Gift className="size-5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-[17px] font-semibold tracking-[-0.02em] text-fg">Gift Agent</span>
            <span className="text-[11px] font-medium text-fg3">礼物提案</span>
          </span>
        </Link>
        <ThemeToggle />
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-[1120px] items-center gap-8 px-4 pb-10 sm:px-6 lg:min-h-[calc(100dvh-64px)] lg:grid-cols-[minmax(0,1fr)_minmax(390px,460px)] lg:gap-16 lg:px-8 lg:pb-16">
        <aside className="hidden lg:flex lg:flex-col">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 py-1.5 text-[11px] font-semibold text-accent">
            <Gift className="size-3.5" strokeWidth={2} aria-hidden="true" />
            一份有依据的礼物提案
          </span>
          <p className="mt-5 max-w-[520px] text-[46px] leading-[1.12] font-semibold tracking-[-0.04em] text-fg xl:text-[54px]">
            把礼物选对，
            <br />
            先把人听懂。
          </p>
          <p className="mt-5 max-w-[440px] text-[15px] leading-[1.75] text-fg2">
            不急着推荐。先聊聊你在意的那个人，Gift Agent 再把线索整理成一份说得出理由的提案。
          </p>
          <ul className="mt-9 grid max-w-[480px] gap-2.5">
            {HIGHLIGHTS.map(({ icon: Icon, title: highlightTitle, description: text }) => (
              <li
                key={highlightTitle}
                className="glass-card flex items-start gap-3 rounded-[18px] px-4 py-3"
              >
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-soft)] text-accent"
                  aria-hidden="true"
                >
                  <Icon className="size-[18px]" strokeWidth={1.9} />
                </span>
                <span>
                  <span className="block text-[14px] font-semibold text-fg">{highlightTitle}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-relaxed text-fg2">
                    {text}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </aside>

        <section className="glass-panel rounded-[28px] p-5 sm:p-8">
          <div>
            <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.03em] text-fg sm:text-[32px]">
              {title}
            </h1>
            {description && (
              <p className="mt-2 text-[13.5px] leading-relaxed text-fg2">{description}</p>
            )}
          </div>
          <div className="mt-6">{children}</div>
        </section>
      </main>
    </div>
  );
}
