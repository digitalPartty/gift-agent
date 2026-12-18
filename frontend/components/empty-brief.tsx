const SLOTS = [
  { label: "给谁", hint: "关系 / 名字" },
  { label: "什么日子", hint: "生日 / 节日 / 纪念日" },
  { label: "预算多少", hint: "大概区间就行" },
];

export function EmptyBrief() {
  return (
    <div className="relative flex min-h-[70vh] flex-col justify-center py-10">
      <div
        aria-hidden="true"
        className="radar pointer-events-none absolute top-0 right-0 hidden opacity-70 sm:block"
      />
      <p className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-accent/90">
        <span
          className="size-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none"
          aria-hidden="true"
        />
        AWAITING INPUT // 等待对话
      </p>
      <h1 className="mt-4 max-w-[560px] font-sans text-[40px] leading-[1.2] font-semibold tracking-tight sm:text-[52px]">
        先不急着<span className="text-accent">挑礼物</span>。
      </h1>
      <p className="mt-4 max-w-[420px] text-[15px] leading-[1.9] text-fg/60">
        先说说 TA 是谁。我会把聊到的每一点都记在这份提案里，每一条推荐都能追回你的原话。
      </p>
      <ul className="mt-10 max-w-[520px]">
        {SLOTS.map((slot, index) => (
          <li
            key={slot.label}
            className="flex items-baseline justify-between gap-4 border-t border-fg/10 py-4 last:border-b"
          >
            <span className="flex items-baseline gap-3">
              <span className="font-mono text-[10px] tracking-[0.16em] text-accent/70">
                0{index + 1}
              </span>
              <span className="font-sans text-[18px] font-medium text-fg/85">{slot.label}</span>
            </span>
            <span className="font-mono text-[10px] tracking-[0.14em] text-fg/55">{slot.hint}</span>
          </li>
        ))}
      </ul>
      <p className="mt-6 flex items-center gap-2 font-mono text-[10px] tracking-[0.14em] text-accent/80">
        <span aria-hidden="true">▸</span> 从「对话」开始，输入第一条线索
      </p>
    </div>
  );
}
