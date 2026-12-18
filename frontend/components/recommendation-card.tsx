"use client";

import { WarningIcon } from "@/components/icons";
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
          "hud-corners rounded-[2px] border px-4 py-4 transition-all duration-200 sm:px-5 sm:py-5",
          active
            ? "glow-amber border-amber/60 bg-surface-2"
            : "border-fg/10 bg-surface/45 hover:border-fg/20",
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-accent/85">
              <span>PROPOSAL_{String(index + 1).padStart(2, "0")}</span>
              <span className="text-fg/30" aria-hidden="true">
                {"//"}
              </span>
              <span className="text-celadon">{recommendation.category}</span>
            </p>
            <h3 className="mt-2 font-wenkai text-[22px] leading-snug text-fg sm:text-[24px]">
              {recommendation.name}
            </h3>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-[19px] text-fg">¥{recommendation.price}</p>
            <p className="mt-1 font-mono text-[10px] tracking-[0.12em] text-amber">
              MATCH {recommendation.match_score.toFixed(1)}
            </p>
            <div
              className="mt-1.5 ml-auto h-[3px] w-20 overflow-hidden rounded-full bg-fg/10 sm:w-24"
              aria-hidden="true"
            >
              <div
                className="h-full rounded-full bg-amber"
                style={{ width: `${(recommendation.match_score / 5) * 100}%` }}
              />
            </div>
          </div>
        </div>

        <p className="mt-3.5 text-[14.5px] leading-[1.85] text-fg/80">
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
          <span className="mt-[3px] shrink-0 font-mono text-[9px] tracking-[0.14em] text-accent/85">
            EVIDENCE
          </span>
          <span className="text-fg/60">「{source?.quote ?? recommendation.evidence.phrase}」</span>
        </p>

        <div className="mt-3 flex gap-2 rounded-[2px] border-l-2 border-warn/60 bg-warn/5 px-3 py-2 text-[13px] leading-relaxed text-warn">
          <WarningIcon className="mt-0.5 size-3.5 shrink-0" />
          <p className="flex-1">
            <span className="font-mono text-[10px] tracking-[0.12em]">避雷 // </span>
            <span>{recommendation.caution}</span>
          </p>
        </div>

        <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="标签">
          {recommendation.tags.map((tag) => (
            <li
              key={tag}
              className="rounded-[2px] border border-fg/10 bg-fg/[0.03] px-2 py-0.5 font-mono text-[10px] text-fg/60"
            >
              #{tag}
            </li>
          ))}
        </ul>
      </article>
    </li>
  );
}
