"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck,
  CalendarDays,
  CircleAlert,
  CircleDashed,
  LoaderCircle,
  ScanSearch,
  Settings2,
  Sparkles,
  Wallet,
} from "lucide-react";
import type { GiftBrief, ProgressEvent, Readiness } from "@/types/api";
import { CoachReport } from "@/components/coach-report";
import { EmptyBrief } from "@/components/empty-brief";
import { EvidenceLayer, type EvidenceGeometry } from "@/components/evidence-layer";
import { GenerationProgress } from "@/components/generation-progress";
import { ProfileFieldList } from "@/components/profile-field-list";
import { RecommendationCard } from "@/components/recommendation-card";

export function BriefPanel({
  brief,
  onGenerate,
  generationProgress,
  onCancelGeneration,
  readiness,
  readinessLoading,
  readinessError,
  isTyping,
  onToggleFavorite,
}: {
  brief: GiftBrief;
  onGenerate: () => void;
  generationProgress: ProgressEvent[];
  onCancelGeneration: () => void;
  readiness: Readiness | null;
  readinessLoading: boolean;
  readinessError: string | null;
  isTyping: boolean;
  onToggleFavorite: (recommendationId: string) => Promise<void>;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [hoveredEvidence, setHoveredEvidence] = useState<string | null>(null);
  const [pinnedEvidence, setPinnedEvidence] = useState<string | null>(null);
  const [autoEvidence, setAutoEvidence] = useState<string | null>(null);
  const [geometry, setGeometry] = useState<EvidenceGeometry | null>(null);
  const revealedRef = useRef(false);

  const activeEvidence = hoveredEvidence ?? pinnedEvidence ?? autoEvidence;
  const activeRecommendation = useMemo(
    () => brief.recommendations.find((rec) => rec.gift_id === activeEvidence) ?? null,
    [activeEvidence, brief.recommendations],
  );
  const activeSource = useMemo(
    () =>
      activeRecommendation
        ? brief.fields.find((field) => field.id === activeRecommendation.evidence.source_id)
        : undefined,
    [activeRecommendation, brief.fields],
  );
  const missingReadiness = readiness
    ? [!readiness.llm.ready ? "模型" : null, !readiness.search.ready ? "搜索" : null].filter(
        (item): item is string => Boolean(item),
      )
    : [];
  const canGenerate = Boolean(
    readiness?.recommendation_ready && !readinessLoading && !readinessError && !isTyping,
  );
  const showReadinessBanner =
    brief.stage !== "empty" && brief.stage !== "generating" && !canGenerate;
  const readinessTitle = readinessLoading
    ? "正在检查模型与搜索配置…"
    : readinessError
      ? "无法确认模型与搜索配置"
      : missingReadiness.length > 0
        ? `生成推荐还缺${missingReadiness.join("与")}`
        : "还不能生成推荐";
  const readinessDetail = readinessError
    ? `无法读取配置状态：${readinessError}`
    : readinessLoading
      ? "请稍候，检查完成后即可继续。"
      : missingReadiness.length > 0
        ? "聊天需要可用模型；生成推荐还需要可用搜索。配置好后即可继续。"
        : "请先配置可用的模型与搜索。";
  const readyHint = readinessLoading
    ? "正在检查模型与搜索配置…"
    : readinessError
      ? "无法确认模型与搜索配置。"
      : missingReadiness.length > 0
        ? `生成推荐还缺${missingReadiness.join("与")}。`
        : "当前配置暂不可用。";

  // Draw the first evidence line once when recommendations first appear.
  useEffect(() => {
    if (brief.stage !== "done" || brief.recommendations.length === 0) return;
    if (revealedRef.current) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const firstId = brief.recommendations[0]?.gift_id;
    if (!firstId) return;
    let hideTimer = 0;
    const showTimer = window.setTimeout(() => {
      revealedRef.current = true;
      setAutoEvidence(firstId);
      hideTimer = window.setTimeout(() => {
        setAutoEvidence((current) => (current === firstId ? null : current));
      }, 2600);
    }, 420);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [brief.stage, brief.recommendations]);

  useEffect(() => {
    if (!pinnedEvidence) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPinnedEvidence(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pinnedEvidence]);

  // Measure the phrase -> source geometry inside the scrollable content.
  useLayoutEffect(() => {
    const content = contentRef.current;
    const scroller = scrollRef.current;
    if (!content || !scroller || !activeRecommendation) {
      setGeometry(null);
      return;
    }

    let frame = 0;
    const measure = () => {
      frame = 0;
      const phrase = content.querySelector<HTMLElement>(
        `[data-evidence-phrase="${activeRecommendation.gift_id}"]`,
      );
      const source = content.querySelector<HTMLElement>(
        `[data-evidence-source="${activeRecommendation.evidence.source_id}"]`,
      );
      const caption = content.querySelector<HTMLElement>(
        `[data-evidence-caption="${activeRecommendation.gift_id}"]`,
      );
      if (!phrase || !source) {
        setGeometry(null);
        return;
      }

      const contentRect = content.getBoundingClientRect();
      const phraseRect = phrase.getBoundingClientRect();
      const sourceRect = source.getBoundingClientRect();
      const scrollRect = scroller.getBoundingClientRect();
      const sourceVisible =
        sourceRect.bottom > scrollRect.top + 8 && sourceRect.top < scrollRect.bottom - 8;
      const target = sourceVisible ? source : caption;
      if (!target) {
        setGeometry(null);
        return;
      }

      const targetRect = target.getBoundingClientRect();
      const x1 = phraseRect.left - contentRect.left + phraseRect.width / 2;
      const y1 = phraseRect.bottom - contentRect.top + 2;
      // When the source chip is scrolled out of view, connect to the inline quote instead.
      const x2 = sourceVisible
        ? sourceRect.left - contentRect.left + sourceRect.width / 2
        : targetRect.left - contentRect.left + 18;
      const y2 = sourceVisible
        ? sourceRect.bottom - contentRect.top
        : targetRect.top - contentRect.top + 10;
      const span = Math.max(24, Math.abs(y1 - y2));
      const direction = y2 < y1 ? -1 : 1;
      const d = `M ${x1} ${y1} C ${x1} ${y1 + direction * span * 0.55}, ${x2} ${y2 - direction * span * 0.55}, ${x2} ${y2}`;
      setGeometry({
        d,
        x1,
        y1,
        x2,
        y2,
        width: content.scrollWidth,
        height: content.scrollHeight,
      });
    };

    const scheduleMeasure = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(measure);
    };

    scheduleMeasure();
    const observer = new ResizeObserver(scheduleMeasure);
    observer.observe(content);
    window.addEventListener("resize", scheduleMeasure);
    scroller.addEventListener("scroll", scheduleMeasure, { passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
      scroller.removeEventListener("scroll", scheduleMeasure);
    };
  }, [activeRecommendation]);

  const handleHover = useCallback((giftId: string | null) => setHoveredEvidence(giftId), []);
  const handleToggle = useCallback((giftId: string) => {
    setPinnedEvidence((current) => (current === giftId ? null : giftId));
    setAutoEvidence((current) => (current === giftId ? null : current));
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div ref={scrollRef} className="brief-scroll min-h-0 flex-1 overflow-y-auto">
        <div
          ref={contentRef}
          className="relative mx-auto w-full max-w-[780px] px-5 pt-6 pb-8 sm:px-7 lg:px-9 lg:pt-8 lg:pb-10"
        >
          {brief.stage === "empty" ? (
            <EmptyBrief />
          ) : (
            <>
              {showReadinessBanner && (
                <div
                  role={readinessError ? "alert" : "status"}
                  className="glass-card mb-5 flex flex-col gap-3 rounded-[20px] px-4 py-3.5 text-[12.5px] leading-relaxed text-warn sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5">
                    {readinessLoading ? (
                      <LoaderCircle
                        className="mt-0.5 size-4 shrink-0 animate-spin motion-reduce:animate-none"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    ) : (
                      <CircleAlert
                        className="mt-0.5 size-4 shrink-0"
                        strokeWidth={1.9}
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <p className="font-semibold">{readinessTitle}</p>
                      <p className="mt-0.5 text-fg2">{readinessDetail}</p>
                    </div>
                  </div>
                  <Link
                    href="/account?tab=resources"
                    className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium text-fg hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <Settings2 className="size-4" strokeWidth={1.9} aria-hidden="true" />
                    去配置
                  </Link>
                </div>
              )}
              <header className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-accent">
                    <Sparkles className="size-3.5" strokeWidth={2} aria-hidden="true" />
                    礼物提案
                  </span>
                  <h1 className="mt-3 text-[30px] leading-[1.15] font-semibold tracking-[-0.03em] text-fg sm:text-[36px] lg:text-[40px]">
                    {brief.title}
                  </h1>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {brief.meta.map((item) => {
                      const Icon = item.includes("预算") ? Wallet : CalendarDays;
                      return (
                        <span
                          key={item}
                          className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-fg2"
                        >
                          <Icon
                            className="size-3.5 text-fg3"
                            strokeWidth={1.9}
                            aria-hidden="true"
                          />
                          {item}
                        </span>
                      );
                    })}
                  </div>
                </div>
                {brief.stage === "done" && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--green-soft)] px-3 py-1.5 text-[12px] font-semibold text-green">
                    <BadgeCheck className="size-4" strokeWidth={2} aria-hidden="true" />
                    有据
                  </span>
                )}
              </header>

              <section className="mt-7" aria-labelledby="known-heading">
                <div className="flex items-baseline justify-between gap-4">
                  <h2
                    id="known-heading"
                    className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-fg"
                  >
                    <ScanSearch
                      className="size-4 text-accent"
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    已知
                    <span className="text-[12px] font-medium text-fg3">
                      {brief.fields.length} 条线索
                    </span>
                  </h2>
                  <p className="hidden text-[11px] text-fg3 sm:block">悬停划线，查看原话</p>
                </div>
                <ProfileFieldList fields={brief.fields} activeSourceId={activeSource?.id ?? null} />
                {brief.missing.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-fg3">还差</span>
                    {brief.missing.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--warn-soft)] px-2.5 py-1 text-[11.5px] font-medium text-warn"
                      >
                        <CircleDashed className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                        {item}
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {brief.stage === "ready" && (
                <section className="mt-8" aria-live="polite">
                  <div className="glass-card rounded-[22px] px-4 py-4 sm:px-5">
                    <p className="text-[15px] font-semibold tracking-[-0.01em] text-fg">
                      条件差不多齐了
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed text-fg2">
                      现在可以生成一份送礼策略和礼物推荐。我会联网搜一份真实来源，再按你的关系和目的来判断。
                    </p>
                    <button
                      type="button"
                      onClick={onGenerate}
                      disabled={!canGenerate}
                      className="pressable mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent-fill px-5 text-[13px] font-semibold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Sparkles className="size-4" strokeWidth={2} aria-hidden="true" />
                      生成礼物推荐
                    </button>
                    {!canGenerate && (
                      <p className="mt-2.5 text-[12.5px] leading-relaxed text-warn">
                        {readyHint}{" "}
                        <Link
                          href="/account?tab=resources"
                          className="font-medium text-accent underline underline-offset-2 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        >
                          去配置
                        </Link>
                      </p>
                    )}
                  </div>
                </section>
              )}

              {brief.stage === "generating" && (
                <GenerationProgress progress={generationProgress} onCancel={onCancelGeneration} />
              )}

              {brief.stage === "done" && brief.coach && <CoachReport coach={brief.coach} />}

              {brief.stage === "done" && brief.recommendations.length > 0 && (
                <section className="mt-8" aria-labelledby="proposals-heading">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <h2
                        id="proposals-heading"
                        className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-fg"
                      >
                        <Sparkles
                          className="size-4 text-accent"
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                        提案
                        <span className="text-[12px] font-medium text-fg3">
                          {brief.recommendations.length} 个
                        </span>
                      </h2>
                      <p className="mt-1 text-[13px] text-fg2">
                        这 {brief.recommendations.length} 个，都能说清理由
                      </p>
                    </div>
                    <p className="hidden shrink-0 text-[11px] text-fg3 sm:block">按匹配度排序</p>
                  </div>
                  <ol className="mt-4 space-y-3">
                    {brief.recommendations.map((recommendation, index) => (
                      <RecommendationCard
                        key={recommendation.id}
                        recommendation={recommendation}
                        index={index}
                        active={activeEvidence === recommendation.gift_id}
                        source={brief.fields.find(
                          (field) => field.id === recommendation.evidence.source_id,
                        )}
                        onHover={handleHover}
                        onToggle={handleToggle}
                        onToggleFavorite={onToggleFavorite}
                      />
                    ))}
                  </ol>
                </section>
              )}

              <EvidenceLayer geometry={geometry} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
