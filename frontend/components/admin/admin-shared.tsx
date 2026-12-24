"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, LoaderCircle, RefreshCw, TriangleAlert } from "lucide-react";
import { ApiError } from "@/lib/api";
import type { SessionStage } from "@/types/api";

export type AdminTab =
  | "overview"
  | "gifts"
  | "conversations"
  | "recommendations"
  | "recipients"
  | "models"
  | "users"
  | "invites"
  | "search";
export type GiftStatusFilter = "all" | "active" | "inactive";
export type ConversationStageFilter = "all" | SessionStage;

export interface AdminView {
  tab: AdminTab;
  giftQuery: string;
  giftStatus: GiftStatusFilter;
  conversationQuery: string;
  conversationStage: ConversationStageFilter;
  recommendationQuery: string;
  recipientQuery: string;
  userQuery: string;
}

export type AdminNavigation = Partial<AdminView> & { tab: AdminTab };

export const DEFAULT_ADMIN_VIEW: AdminView = {
  tab: "overview",
  giftQuery: "",
  giftStatus: "all",
  conversationQuery: "",
  conversationStage: "all",
  recommendationQuery: "",
  recipientQuery: "",
  userQuery: "",
};

export const CONTROL_CLASS =
  "min-h-11 w-full rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-strong)] px-3.5 text-[13.5px] text-fg outline-none placeholder:text-fg3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export const STAGE_FILTERS: readonly SessionStage[] = [
  "interview",
  "ready",
  "generating",
  "done",
  "empty",
];

export const STAGE_CLASS: Record<SessionStage, string> = {
  empty: "bg-[var(--accent-soft)] text-fg2",
  interview: "bg-[var(--warn-soft)] text-warn",
  ready: "bg-[var(--warn-soft)] text-warn",
  generating: "bg-[var(--accent-soft)] text-accent",
  done: "bg-[var(--green-soft)] text-green",
};

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export function PanelHeader({
  titleId,
  eyebrow,
  title,
  description,
  action,
}: {
  titleId: string;
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-accent">{eyebrow}</p>
        <h1
          id={titleId}
          className="mt-1.5 text-[28px] leading-tight font-semibold tracking-[-0.04em] text-fg sm:text-[34px]"
        >
          {title}
        </h1>
        <p className="mt-2 max-w-[620px] text-[13px] leading-relaxed text-fg2">{description}</p>
      </div>
      {action}
    </header>
  );
}

export function LoadingBlock({ label }: { label: string }) {
  return (
    <p role="status" className="mt-5 flex items-center gap-2 text-[13px] font-medium text-fg3">
      <LoaderCircle
        className="size-4 animate-spin text-accent motion-reduce:animate-none"
        strokeWidth={2}
        aria-hidden="true"
      />
      {label}
    </p>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="mt-5 flex flex-col gap-3 rounded-[18px] bg-[var(--warn-soft)] px-4 py-3 text-[13px] leading-relaxed text-warn sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-start gap-2">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
        <span>{message}</span>
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="pressable inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[var(--glass-strong)] px-4 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <RefreshCw className="size-3.5" strokeWidth={2} aria-hidden="true" />
          重试
        </button>
      )}
    </div>
  );
}

export function EmptyBlock({ title, description }: { title: string; description: string }) {
  return (
    <div className="glass-card mt-5 rounded-[20px] px-5 py-8 text-center">
      <p className="text-[15px] font-semibold tracking-[-0.01em] text-fg">{title}</p>
      <p className="mx-auto mt-1.5 max-w-[420px] text-[13px] leading-relaxed text-fg3">
        {description}
      </p>
    </div>
  );
}

const BADGE_TONES = {
  accent: "bg-[var(--accent-soft)] text-accent",
  green: "bg-[var(--green-soft)] text-green",
  warn: "bg-[var(--warn-soft)] text-warn",
  muted: "glass-pill text-fg2",
} as const;

export function StatusBadge({
  tone,
  children,
  icon,
}: {
  tone: keyof typeof BADGE_TONES;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${BADGE_TONES[tone]}`}
    >
      {icon}
      {children}
    </span>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  ariaLabel,
  disabled = false,
  pending = false,
  tone = "accent",
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  ariaLabel?: string;
  disabled?: boolean;
  pending?: boolean;
  tone?: "accent" | "danger";
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel ?? label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`pressable inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--glass-border)] px-3 text-[12px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60 ${
        checked
          ? tone === "danger"
            ? "bg-[var(--warn-soft)] text-warn"
            : "bg-[var(--accent-soft)] text-accent"
          : "bg-[var(--glass-strong)] text-fg2 hover:text-fg"
      }`}
    >
      {pending && (
        <LoaderCircle
          className="size-3.5 animate-spin motion-reduce:animate-none"
          strokeWidth={2}
          aria-hidden="true"
        />
      )}
      <span className="whitespace-nowrap">{label}</span>
      <span
        aria-hidden="true"
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? (tone === "danger" ? "bg-warn" : "bg-accent-fill") : "bg-[var(--glass-border)]"
        }`}
      >
        <span
          className={`inline-block size-4 rounded-full bg-white shadow-sm transition-transform ${
            checked ? "translate-x-[18px]" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
  );
}

export function PaginationControls({
  page,
  pageSize,
  total,
  onPageChange,
  disabled = false,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) {
  if (total <= pageSize) return null;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = Math.min(total, page * pageSize + 1);
  const end = Math.min(total, (page + 1) * pageSize);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[12px] text-fg3">
      <p>
        第 {start}–{end} 条，共 {total} 条
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={disabled || page <= 0}
          aria-label="上一页"
          className="pressable glass-pill inline-flex min-h-11 items-center gap-1 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ChevronLeft className="size-3.5" strokeWidth={2} aria-hidden="true" />
          上一页
        </button>
        <span className="px-1 font-medium text-fg2">
          {Math.min(page + 1, pageCount)} / {pageCount}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={disabled || page + 1 >= pageCount}
          aria-label="下一页"
          className="pressable glass-pill inline-flex min-h-11 items-center gap-1 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          下一页
          <ChevronRight className="size-3.5" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
