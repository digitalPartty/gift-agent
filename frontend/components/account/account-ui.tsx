import type { ReactNode } from "react";
import { LoaderCircle, RefreshCw, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { secondaryButtonClass } from "@/components/auth/form-field";

export const STAGE_LABELS: Record<string, string> = {
  empty: "未开始",
  interview: "了解中",
  ready: "可生成",
  generating: "生成中",
  done: "已生成",
};

export function stageLabel(stage: string | null | undefined): string {
  return STAGE_LABELS[stage ?? ""] ?? "未知阶段";
}

export function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  if (typeof value === "string") {
    return splitListInput(value);
  }
  return [];
}

export function splitListInput(value: string): string[] {
  const items = value
    .split(/[,，、\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
  return Array.from(new Set(items));
}

export function formatPrice(price: unknown, currency?: unknown): string {
  const value = asNumber(price);
  if (value === null || value <= 0) return "价格待查";
  const code = asText(currency);
  const prefix = !code || code === "CNY" ? "¥" : `${code} `;
  return `${prefix}${value.toLocaleString("zh-CN", { maximumFractionDigits: 2 })}`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "时间未知";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "时间未知";
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatBudget(min: number | null, max: number | null): string | null {
  if (min !== null && max !== null)
    return `¥${min.toLocaleString("zh-CN")}–¥${max.toLocaleString("zh-CN")}`;
  if (min !== null) return `¥${min.toLocaleString("zh-CN")} 起`;
  if (max !== null) return `¥${max.toLocaleString("zh-CN")} 以内`;
  return null;
}

export function LoadingBlock({ label = "正在加载…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2.5 px-4 py-16 text-[13px] font-medium text-fg2"
    >
      <LoaderCircle
        className="size-4 animate-spin text-accent motion-reduce:animate-none"
        strokeWidth={2}
        aria-hidden="true"
      />
      {label}
    </div>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="glass-card flex flex-col gap-3 rounded-[20px] px-4 py-4 text-[13px] leading-relaxed text-warn sm:flex-row sm:items-center sm:justify-between"
    >
      <span className="flex items-start gap-2.5">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
        <span>{message}</span>
      </span>
      {onRetry && (
        <button type="button" onClick={onRetry} className={secondaryButtonClass + " shrink-0"}>
          <RefreshCw className="size-4" strokeWidth={1.9} aria-hidden="true" />
          重试
        </button>
      )}
    </div>
  );
}

export function EmptyBlock({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "glass-card flex flex-col items-center rounded-[22px] px-4 text-center",
        compact ? "py-5" : "py-9",
      )}
    >
      <span
        className="flex size-11 items-center justify-center rounded-[14px] bg-[var(--accent-soft)] text-accent"
        aria-hidden="true"
      >
        <Icon className="size-5" strokeWidth={1.9} />
      </span>
      <h3 className="mt-3 text-[15px] font-semibold tracking-[-0.01em] text-fg">{title}</h3>
      <p className="mt-1 max-w-[420px] text-[12.5px] leading-relaxed text-fg2">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SectionHeading({
  id,
  title,
  description,
  action,
}: {
  id?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h2 id={id} className="text-[20px] leading-snug font-semibold tracking-[-0.02em] text-fg">
          {title}
        </h2>
        {description && (
          <p className="mt-1 max-w-[620px] text-[12.5px] leading-relaxed text-fg2">{description}</p>
        )}
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}
