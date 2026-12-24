import Link from "next/link";
import { Gift, Plus, Settings2 } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";

export function TopBar({ onNewChat }: { onNewChat: () => void }) {
  return (
    <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
      <Link
        href="/"
        aria-label="Gift Agent 首页"
        className="flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <span className="icon-tile size-10 shrink-0 rounded-[12px]">
          <Gift className="size-5" strokeWidth={1.9} aria-hidden="true" />
        </span>
        <span className="hidden min-w-0 flex-col sm:flex">
          <span className="text-[17px] font-semibold tracking-[-0.02em] text-fg">Gift Agent</span>
          <span className="text-[11px] font-medium text-fg3">礼物提案</span>
        </span>
      </Link>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 lg:gap-3">
        <span className="glass-pill hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-fg2 sm:inline-flex">
          <span className="size-1.5 rounded-full bg-green" aria-hidden="true" />
          实时数据
        </span>
        <Link
          href="/admin"
          aria-label="管理后台"
          title="管理后台"
          className="pressable glass-pill inline-flex size-11 items-center justify-center rounded-full text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Settings2 className="size-[18px]" strokeWidth={1.8} aria-hidden="true" />
        </Link>
        <ThemeToggle />
        <UserMenu />
        <button
          type="button"
          onClick={onNewChat}
          aria-label="新对话"
          className="pressable glass-pill inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium text-fg hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:px-4"
        >
          <Plus className="size-4" strokeWidth={2} />
          <span className="hidden sm:inline">新对话</span>
        </button>
      </div>
    </header>
  );
}
