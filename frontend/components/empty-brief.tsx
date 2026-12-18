const SLOTS = [
  { label: "给谁", hint: "关系 / 名字" },
  { label: "什么日子", hint: "生日 / 节日 / 纪念日" },
  { label: "预算多少", hint: "大概区间就行" },
];

export function EmptyBrief() {
  return (
    <div className="flex min-h-[70vh] flex-col justify-center py-10">
      <p className="font-mono text-[10px] tracking-[0.2em] text-celadon">
        GIFTING BRIEF · 礼物提案
      </p>
      <h1 className="mt-4 font-wenkai text-[40px] leading-[1.25] sm:text-[52px]">
        先不急着挑礼物。
      </h1>
      <p className="mt-4 max-w-[420px] text-[15px] leading-[1.9] text-paper/60">
        先说说 TA 是谁。我会把聊到的每一点都记在这份提案里，每一条推荐都能追回你的原话。
      </p>
      <ul className="mt-10 max-w-[520px]">
        {SLOTS.map((slot) => (
          <li
            key={slot.label}
            className="flex items-baseline justify-between gap-4 border-t border-paper/15 py-4 last:border-b"
          >
            <span className="font-wenkai text-[20px] text-paper/85">{slot.label}</span>
            <span className="font-mono text-[10px] tracking-[0.14em] text-paper/60">
              {slot.hint}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-6 font-mono text-[10px] text-paper/60">从「对话」开始 →</p>
    </div>
  );
}
