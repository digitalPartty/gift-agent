"use client";

import { useEffect, useState } from "react";
import { Check, Lightbulb, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProgressEvent } from "@/types/api";

const STEPS = [
  { id: "understand", label: "读懂你的条件" },
  { id: "search", label: "联网搜索真实来源" },
  { id: "compose", label: "撰写送礼教练策略" },
  { id: "verify", label: "核对出处与原话" },
] as const;

const TIPS = [
  "每条推荐都要有可点击的真实来源，所以要先上网查一查。",
  "推荐理由会原样引用你说过的话，不凭空编造。",
  "结果没通过出处校验时会自动重写，不会把半成品给你。",
  "可以趁这时候想想：TA 最近有没有提过想要什么？",
];

export function GenerationProgress({
  progress,
  onCancel,
}: {
  progress: ProgressEvent[];
  onCancel?: () => void;
}) {
  const [elapsed, setElapsed] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setTipIndex((index) => (index + 1) % TIPS.length), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const latestEvent = (step: string) => progress.findLast((event) => event.step === step);
  const running = [...STEPS].reverse().find((step) => latestEvent(step.id)?.state === "running");
  const detail = running ? latestEvent(running.id)?.detail : undefined;
  const waitHint = elapsed >= 60 ? "比平时慢一点，还在等模型回复…" : "通常 20–45 秒";

  return (
    <section className="mt-8" aria-live="polite" aria-busy="true">
      <div className="glass-card rounded-[22px] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-fg">
              <LoaderCircle
                className="size-4 shrink-0 animate-spin text-accent motion-reduce:animate-none"
                strokeWidth={2}
                aria-hidden="true"
              />
              正在为你准备送礼策略
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-fg2">{detail ?? "正在开始…"}</p>
          </div>
          <span className="glass-pill inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-fg2">
            <span aria-hidden="true">已用</span> {elapsed} 秒
            <span className="text-fg3">· {waitHint}</span>
          </span>
        </div>

        <ol className="mt-5 grid gap-2" aria-label="生成进度">
          {STEPS.map((step) => {
            const state = latestEvent(step.id)?.state ?? "pending";
            return (
              <li
                key={step.id}
                aria-current={state === "running" ? "step" : undefined}
                className="flex items-center gap-2.5"
              >
                {state === "done" ? (
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--green-soft)] text-green">
                    <Check className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
                  </span>
                ) : state === "running" ? (
                  <LoaderCircle
                    className="size-5 shrink-0 animate-spin text-accent motion-reduce:animate-none"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    className="size-5 shrink-0 rounded-full border border-[var(--ring-track)]"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={cn(
                    "text-[13.5px]",
                    state === "done" && "text-fg2",
                    state === "running" && "font-medium text-fg",
                    state === "pending" && "text-fg3",
                  )}
                >
                  {step.label}
                </span>
                {state === "running" && (
                  <span className="ml-auto text-[11px] font-medium text-accent">进行中</span>
                )}
                {state === "done" && <span className="sr-only">已完成</span>}
              </li>
            );
          })}
        </ol>

        <div className="mt-4 flex items-start gap-2.5 rounded-[14px] bg-[var(--accent-soft)] px-3 py-2.5">
          <Lightbulb
            className="mt-0.5 size-4 shrink-0 text-accent"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <p className="text-[12px] leading-relaxed text-fg2">
            <span className="font-semibold text-fg">小贴士 · </span>
            {TIPS[tipIndex]}
          </p>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11.5px] text-fg3">不用刷新，结果会自动出现在这里。</p>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-9 rounded-full px-3 text-[12px] font-medium text-fg3 underline underline-offset-4 transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              不等了，取消
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-3" aria-hidden="true">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="glass-card h-[120px] animate-pulse rounded-[22px] motion-reduce:animate-none"
          />
        ))}
      </div>
    </section>
  );
}
