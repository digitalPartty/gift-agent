"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { GiftBrief } from "@/types/api";
import { EmptyBrief } from "@/components/empty-brief";
import { EvidenceLayer, type EvidenceGeometry } from "@/components/evidence-layer";
import { ProfileFieldList } from "@/components/profile-field-list";
import { RecommendationCard } from "@/components/recommendation-card";

export function BriefPanel({ brief }: { brief: GiftBrief }) {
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
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-void">
      <div aria-hidden="true" className="panel-glow pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="tech-grid tech-grid-fade pointer-events-none absolute inset-0 opacity-70"
      />
      <div
        aria-hidden="true"
        className="scanlines pointer-events-none absolute inset-0 opacity-50"
      />
      <div aria-hidden="true" className="scan-beam" />

      <div ref={scrollRef} className="brief-scroll relative z-10 min-h-0 flex-1 overflow-y-auto">
        <div
          ref={contentRef}
          className="relative mx-auto w-full max-w-[780px] px-5 pt-7 pb-16 sm:px-8 lg:px-10 lg:pt-10 lg:pb-16"
        >
          {brief.stage === "empty" ? (
            <EmptyBrief />
          ) : (
            <>
              <header className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-accent/90">
                    <span
                      className="size-1.5 rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)]"
                      aria-hidden="true"
                    />
                    GIFTING BRIEF // 礼物提案
                  </p>
                  <h1 className="mt-3 font-sans text-[30px] leading-[1.2] font-semibold tracking-tight text-fg sm:text-[34px] lg:text-[38px]">
                    {brief.title}
                  </h1>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tracking-[0.06em] text-fg/55">
                    {brief.meta.map((item, index) => (
                      <span key={item} className="inline-flex items-center gap-3">
                        {index > 0 && (
                          <span className="text-accent/40" aria-hidden="true">
                            /
                          </span>
                        )}
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
                {brief.stage === "done" && <Seal />}
              </header>

              <section className="mt-7 border-t border-fg/10 pt-5" aria-labelledby="known-heading">
                <div className="flex items-baseline justify-between gap-4">
                  <h2
                    id="known-heading"
                    className="font-mono text-[10px] tracking-[0.2em] text-fg/55"
                  >
                    <span className="text-accent">EVIDENCE BASE</span>
                    <span className="mx-1.5 text-fg/30" aria-hidden="true">
                      {"//"}
                    </span>
                    已知 <span className="text-accent">{brief.fields.length}</span>
                  </h2>
                  <p className="hidden font-mono text-[10px] tracking-[0.08em] text-fg/55 sm:block">
                    HOVER TO TRACE // 悬停划线
                  </p>
                </div>
                <ProfileFieldList fields={brief.fields} activeSourceId={activeSource?.id ?? null} />
                {brief.missing.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] tracking-[0.16em] text-amber">
                      AWAITING
                    </span>
                    {brief.missing.map((item) => (
                      <span
                        key={item}
                        className="rounded-[2px] border border-dashed border-amber/40 px-2.5 py-1 font-mono text-[10.5px] text-amber/90"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {brief.stage === "generating" && (
                <section className="mt-8 border-t border-fg/10 pt-6" aria-live="polite">
                  <p className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.08em] text-accent">
                    <span
                      className="inline-block size-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                    {brief.progress ?? "正在筛选…"}
                    <span className="terminal-caret" aria-hidden="true">
                      ▌
                    </span>
                  </p>
                  <div className="mt-5 space-y-3" aria-hidden="true">
                    {[0, 1, 2].map((index) => (
                      <div
                        key={index}
                        className="h-[132px] animate-pulse rounded-[2px] border border-fg/10 bg-surface/30 motion-reduce:animate-none"
                      />
                    ))}
                  </div>
                </section>
              )}

              {brief.stage === "done" && brief.recommendations.length > 0 && (
                <section
                  className="mt-8 border-t border-fg/10 pt-6"
                  aria-labelledby="proposals-heading"
                >
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-accent/90">
                        <span>PROPOSALS</span>
                        <span className="text-fg/30" aria-hidden="true">
                          {"//"}
                        </span>
                        <span>提案</span>
                      </p>
                      <h2
                        id="proposals-heading"
                        className="mt-2 font-sans text-[21px] leading-snug font-semibold tracking-tight sm:text-[24px]"
                      >
                        这 {brief.recommendations.length} 个，都能说清理由
                      </h2>
                    </div>
                    <p className="hidden shrink-0 font-mono text-[10px] tracking-[0.1em] text-fg/55 sm:block">
                      SORTED BY MATCH
                    </p>
                  </div>
                  <ol className="mt-4 space-y-3">
                    {brief.recommendations.map((recommendation, index) => (
                      <RecommendationCard
                        key={recommendation.gift_id}
                        recommendation={recommendation}
                        index={index}
                        active={activeEvidence === recommendation.gift_id}
                        source={brief.fields.find(
                          (field) => field.id === recommendation.evidence.source_id,
                        )}
                        onHover={handleHover}
                        onToggle={handleToggle}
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

function Seal() {
  return (
    <div
      aria-hidden="true"
      className="hidden size-[58px] shrink-0 rotate-3 flex-col items-center justify-center gap-1 rounded-full border border-amber/70 bg-amber/5 font-wenkai text-[15px] leading-none text-amber shadow-[0_0_26px_-10px_rgba(245,181,68,0.6)] sm:flex"
    >
      <span>有据</span>
      <span className="font-mono text-[6.5px] tracking-[0.16em] text-amber/80">VERIFIED</span>
    </div>
  );
}
