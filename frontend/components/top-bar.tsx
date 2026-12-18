import { PlusIcon } from "@/components/icons";

export function TopBar({ onNewChat }: { onNewChat: () => void }) {
  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center justify-between border-b border-accent/15 bg-panel/90 px-4 backdrop-blur-sm sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <span className="relative flex size-7 shrink-0 items-center justify-center rounded-[3px] border border-accent/40 bg-accent/10">
          <span className="font-mono text-[13px] font-semibold text-accent">g</span>
          <span
            className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-amber"
            aria-hidden="true"
          />
        </span>
        <span className="flex min-w-0 flex-col leading-none">
          <span className="font-mono text-[14px] font-semibold tracking-tight text-fg">
            gift-agent<span className="ml-1 text-accent">{"//"}</span>
          </span>
          <span className="mt-1 hidden font-mono text-[9px] tracking-[0.2em] text-fg/55 sm:block">
            GIFT DECISION CONSOLE
          </span>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <span className="hidden items-center gap-2 rounded-[2px] border border-accent/20 bg-accent/5 px-2.5 py-1 font-mono text-[10px] tracking-[0.12em] text-accent/90 sm:inline-flex">
          <span
            className="size-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none"
            aria-hidden="true"
          />
          DEMO FEED
        </span>
        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex h-11 items-center gap-1.5 rounded-[2px] border border-accent/30 bg-accent/5 px-3.5 font-mono text-[11px] tracking-[0.08em] text-fg transition hover:border-accent/70 hover:bg-accent/10 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <PlusIcon className="size-3.5" />
          新对话
        </button>
      </div>
    </header>
  );
}
