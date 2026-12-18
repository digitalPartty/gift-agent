import { ArrowRight, CalendarDays, Sparkles, UserRound, Wallet } from "lucide-react";

const SLOTS = [
  { label: "给谁", hint: "关系 / 名字", icon: UserRound },
  { label: "什么日子", hint: "生日 / 节日 / 纪念日", icon: CalendarDays },
  { label: "预算多少", hint: "大概区间就行", icon: Wallet },
];

export function EmptyBrief() {
  return (
    <div className="relative flex min-h-[70vh] flex-col justify-center overflow-hidden py-10">
      <div
        aria-hidden="true"
        className="ai-orb pointer-events-none absolute top-0 right-0 z-0 size-60 opacity-40 sm:size-72 sm:opacity-70"
      />
      <div className="relative z-10">
        <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium text-fg2">
          <Sparkles className="size-3.5 text-accent" strokeWidth={2} aria-hidden="true" />
          等待你的第一条线索
        </span>
        <h1 className="mt-4 max-w-[560px] text-[40px] leading-[1.15] font-semibold tracking-[-0.04em] text-fg sm:text-[52px]">
          先不急着挑礼物。
        </h1>
        <p className="mt-4 max-w-[430px] text-[15px] leading-[1.7] text-fg2">
          先说说 TA 是谁。我会把聊到的每一点都记在这份提案里，每一条推荐都能追回你的原话。
        </p>
        <ul className="mt-8 grid max-w-[520px] gap-2.5">
          {SLOTS.map(({ label, hint, icon: Icon }) => (
            <li key={label} className="glass-card flex items-center gap-3 rounded-[18px] px-4 py-3">
              <span
                className="flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--accent-soft)] text-accent"
                aria-hidden="true"
              >
                <Icon className="size-[18px]" strokeWidth={1.9} />
              </span>
              <span className="flex-1 text-[15px] font-medium text-fg">{label}</span>
              <span className="text-[12px] text-fg3">{hint}</span>
            </li>
          ))}
        </ul>
        <p className="mt-6 inline-flex items-center gap-1.5 text-[12px] font-medium text-fg3">
          从「对话」开始，输入第一条线索
          <ArrowRight className="size-3.5" strokeWidth={2} aria-hidden="true" />
        </p>
      </div>
    </div>
  );
}
