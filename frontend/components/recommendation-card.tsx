"use client";

import type { ProfileField, Recommendation } from "@/types/api";
import { splitReason } from "@/lib/reason";
import { cn } from "@/lib/utils";

interface RecommendationCardProps {
  recommendation: Recommendation;
  index: number;
  active: boolean;
  source?: ProfileField;
  onHover: (giftId: string | null) => void;
  onToggle: (giftId: string) => void;
}

export function RecommendationCard({
  recommendation,
  index,
  active,
  source,
  onHover,
  onToggle,
}: RecommendationCardProps) {
  const { before, evidence, after } = splitReason(
    recommendation.reason,
    recommendation.evidence.phrase,
  );
  const captionId = `evidence-caption-${recommendation.gift_id}`;

  return (
    <li
      className="animate-rise motion-reduce:animate-none"
      style={{ animationDelay: `${140 + index * 90}ms` }}
    >
      <article
        className={cn(
          "rounded-[3px] border px-4 py-4 transition-colors duration-200 sm:px-5 sm:py-5",
          active ? "border-apricot/45 bg-ink-soft" : "border-paper/10 bg-ink-soft/70",
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-[10px] tracking-[0.16em] text-celadon">
              {recommendation.category}
            </p>
            <h3 className="mt-1.5 font-wenkai text-[22px] leading-snug text-paper sm:text-[24px]">
              {recommendation.name}
            </h3>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-[18px] text-paper">¥{recommendation.price}</p>
            <p className="mt-1 font-mono text-[11px] text-apricot">
              匹配 {recommendation.match_score.toFixed(1)}
            </p>
          </div>
        </div>

        <p className="mt-3.5 text-[14.5px] leading-[1.85] text-paper/80">
          {before}
          {evidence && (
            <button
              type="button"
              data-evidence-phrase={recommendation.gift_id}
              aria-expanded={active}
              aria-controls={captionId}
              onMouseEnter={() => onHover(recommendation.gift_id)}
              onMouseLeave={() => onHover(null)}
              onFocus={() => onHover(recommendation.gift_id)}
              onBlur={() => onHover(null)}
              onClick={() => onToggle(recommendation.gift_id)}
              className={cn("evidence-phrase", active && "is-active")}
            >
              {evidence}
            </button>
          )}
          {after}
        </p>

        <p
          id={captionId}
          data-evidence-caption={recommendation.gift_id}
          aria-hidden={!active}
          className={cn(
            "mt-1.5 flex min-h-[22px] items-start gap-2 font-wenkai text-[12.5px] leading-relaxed transition-opacity duration-200",
            active ? "opacity-100" : "opacity-0",
          )}
        >
          <span className="mt-[3px] shrink-0 font-mono text-[9px] tracking-[0.14em] text-celadon">
            依据
          </span>
          <span className="text-paper/60">
            「{source?.quote ?? recommendation.evidence.phrase}」
          </span>
        </p>

        <div className="mt-2 flex gap-2 text-[13.5px] leading-relaxed text-vermilion-bright">
          <span className="mt-[2px] shrink-0 font-mono text-[10px] tracking-[0.12em]">避雷</span>
          <p>{recommendation.caution}</p>
        </div>

        <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="标签">
          {recommendation.tags.map((tag) => (
            <li
              key={tag}
              className="rounded-full border border-paper/15 px-2.5 py-0.5 font-mono text-[10px] text-paper/60"
            >
              {tag}
            </li>
          ))}
        </ul>
      </article>
    </li>
  );
}
