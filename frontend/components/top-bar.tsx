import { PlusIcon } from "@/components/icons";

export function TopBar({ onNewChat }: { onNewChat: () => void }) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-ink/10 bg-paper px-4 sm:px-6">
      <div className="flex min-w-0 items-baseline gap-2.5">
        <span className="shrink-0 font-mono text-[15px] font-semibold tracking-tight text-ink">
          gift-agent
          <span
            className="ml-0.5 inline-block size-1.5 rounded-full bg-apricot align-middle"
            aria-hidden="true"
          />
        </span>
        <span className="hidden truncate font-wenkai text-[13px] text-ink/65 md:inline">
          把「送什么」聊成「就送这个」
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <span className="hidden rounded-full border border-ink/15 px-2.5 py-0.5 font-mono text-[10px] text-ink/65 sm:inline">
          演示数据
        </span>
        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex h-11 items-center gap-1.5 rounded-[2px] border border-ink/15 px-3.5 text-[13px] text-ink/80 transition hover:border-ink/40 hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
        >
          <PlusIcon className="size-3.5" />
          新对话
        </button>
      </div>
    </header>
  );
}
