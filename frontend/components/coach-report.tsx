import {
  ArrowUpRight,
  Compass,
  HeartHandshake,
  MessageSquareText,
  Scale,
  ShieldAlert,
} from "lucide-react";
import type { CoachReport as CoachReportData } from "@/types/api";

const SECTIONS: {
  key: keyof CoachReportData;
  label: string;
  icon: typeof Compass;
  wide?: boolean;
}[] = [
  { key: "relationship_read", label: "关系判断", icon: Compass },
  { key: "what_you_gain", label: "送礼后可能带来什么", icon: ArrowUpRight },
  { key: "how_to_give", label: "怎么送更得体", icon: HeartHandshake },
  { key: "if_not_met", label: "没达到预期，怎么处理关系", icon: Scale },
  { key: "script", label: "可以这样说", icon: MessageSquareText, wide: true },
  { key: "boundaries", label: "分寸与边界", icon: ShieldAlert, wide: true },
];

export function CoachReport({ coach }: { coach: CoachReportData }) {
  return (
    <section aria-labelledby="coach-heading" className="mt-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2
            id="coach-heading"
            className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-fg"
          >
            <Compass className="size-4 text-accent" strokeWidth={1.9} aria-hidden="true" />
            送礼教练
          </h2>
          <p className="mt-1 text-[13px] text-fg2">先把关系想清楚，再决定送什么。</p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {SECTIONS.map(({ key, label, icon: Icon, wide }) => (
          <article
            key={key}
            data-coach-section={key}
            className={
              wide
                ? "glass-card rounded-[20px] px-4 py-4 sm:col-span-2"
                : "glass-card rounded-[20px] px-4 py-4"
            }
          >
            <h3 className="flex items-center gap-2 text-[12px] font-medium text-fg3">
              <Icon className="size-3.5 text-accent" strokeWidth={1.9} aria-hidden="true" />
              {label}
            </h3>
            <p className="mt-2 text-[14px] leading-[1.75] text-fg">{coach[key]}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
