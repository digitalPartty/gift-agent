"use client";

import { useState } from "react";
import { ExternalLink, Heart, Link2, LoaderCircle, ShieldAlert } from "lucide-react";
import type { ProfileField, Recommendation } from "@/types/api";
import { describeError } from "@/lib/api";
import { splitReason } from "@/lib/reason";
import { cn } from "@/lib/utils";

interface RecommendationCardProps {
  recommendation: Recommendation;
  index: number;
  active: boolean;
  source?: ProfileField;
  onHover: (giftId: string | null) => void;
  onToggle: (giftId: string) => void;
  onToggleFavorite: (recommendationId: string) => Promise<void>;
}

export function RecommendationCard({
  recommendation,
  index,
  active,
  source,
  onHover,
  onToggle,
  onToggleFavorite,
}: RecommendationCardProps) {
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const [favoriteError, setFavoriteError] = useState("");
  const { before, evidence, after } = splitReason(
    recommendation.reason,
    recommendation.evidence.phrase,
  );
  const captionId = `evidence-caption-${recommendation.gift_id}`;
  const isFavorite = Boolean(recommendation.favorite_id);

  const handleToggleFavorite = async () => {
    if (favoriteBusy) return;
    setFavoriteBusy(true);
    setFavoriteError("");
    try {
      await onToggleFavorite(recommendation.id);
    } catch (error) {
      setFavoriteError(describeError(error));
    } finally {
      setFavoriteBusy(false);
    }
  };

  return (
    <li
      className="animate-rise motion-reduce:animate-none"
      style={{ animationDelay: `${140 + index * 90}ms` }}
    >
      <article
        data-recommendation-card={recommendation.gift_id}
        className={cn(
          "glass-card rounded-[24px] px-4 py-4 transition-all duration-200 sm:px-5 sm:py-5",
          active && "card-active",
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-fg3">{recommendation.category}</p>
            <h3 className="mt-1 text-[19px] leading-snug font-semibold tracking-[-0.02em] text-fg sm:text-[21px]">
              {recommendation.name}
            </h3>
            <p className="mt-1.5 text-[14px] font-semibold text-fg">
              {recommendation.price > 0 ? `¥${recommendation.price}` : "价格待查"}
            </p>
            {recommendation.verification?.note && (
              <p
                className={cn(
                  "mt-1 text-[11.5px] font-medium",
                  recommendation.verification.source_verified ? "text-green" : "text-warn",
                )}
              >
                {recommendation.verification.note}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleFavorite()}
              disabled={favoriteBusy}
              aria-pressed={isFavorite}
              aria-label={
                isFavorite ? `取消收藏 ${recommendation.name}` : `收藏 ${recommendation.name}`
              }
              title={isFavorite ? "取消收藏" : "收藏"}
              className={cn(
                "pressable glass-pill inline-flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45",
                isFavorite ? "text-caution" : "text-fg2 hover:text-fg",
              )}
            >
              {favoriteBusy ? (
                <LoaderCircle
                  className="size-[18px] animate-spin motion-reduce:animate-none"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              ) : (
                <Heart
                  className={cn("size-[18px]", isFavorite && "fill-current")}
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              )}
            </button>
            <MatchRing score={recommendation.match_score} />
            {favoriteError && (
              <p
                role="alert"
                className="max-w-[96px] text-center text-[10.5px] leading-snug text-warn"
              >
                {favoriteError}
              </p>
            )}
          </div>
        </div>

        <p className="mt-3 text-[14.5px] leading-[1.75] text-fg">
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
            "mt-1.5 flex min-h-[22px] items-start gap-1.5 text-[12.5px] leading-relaxed transition-opacity duration-200",
            active ? "opacity-100" : "opacity-0",
          )}
        >
          <Link2
            className="mt-0.5 size-3.5 shrink-0 text-accent"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <span className="shrink-0 font-medium text-fg3">来自你的线索</span>
          <span className="text-fg2">
            {source ? `${source.label} · ${source.value}` : `「${recommendation.evidence.phrase}」`}
          </span>
        </p>

        <div className="mt-3.5 flex items-start gap-2 border-t border-[var(--ring-track)] pt-3.5">
          <span className="mt-px inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--caution-soft)] px-2 py-0.5 text-[11px] font-semibold text-caution">
            <ShieldAlert className="size-3" strokeWidth={2} aria-hidden="true" />
            避雷
          </span>
          <p className="flex-1 text-[13px] leading-relaxed text-fg2">{recommendation.caution}</p>
        </div>

        {recommendation.source?.url && (
          <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-relaxed text-fg3">
            <ExternalLink
              className="mt-0.5 size-3.5 shrink-0"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <span className="shrink-0">来源</span>
            <a
              href={recommendation.source.url}
              target="_blank"
              rel="noreferrer noopener"
              className="min-w-0 truncate text-accent underline underline-offset-2 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {recommendation.source.title || recommendation.source.url}
            </a>
          </p>
        )}

        <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="标签">
          {recommendation.tags.map((tag) => (
            <li
              key={tag}
              className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-accent"
            >
              #{tag}
            </li>
          ))}
        </ul>
      </article>
    </li>
  );
}

function MatchRing({ score }: { score: number }) {
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(5, score));
  const dash = circumference * (clamped / 5);

  return (
    <div
      className="flex shrink-0 flex-col items-center gap-1"
      role="img"
      aria-label={`匹配度 ${score.toFixed(1)} / 5`}
    >
      <div className="relative flex size-[52px] items-center justify-center">
        <svg viewBox="0 0 48 48" className="size-[52px] -rotate-90" aria-hidden="true">
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            stroke="var(--ring-track)"
            strokeWidth="4"
          />
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference}`}
          />
        </svg>
        <span className="absolute text-[12.5px] font-semibold tracking-[-0.02em] text-fg">
          {score.toFixed(1)}
        </span>
      </div>
      <span className="text-[10px] font-medium text-fg3">匹配</span>
    </div>
  );
}
