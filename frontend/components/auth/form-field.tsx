import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "glass-pill min-h-11 w-full rounded-[16px] px-3.5 py-2.5 text-[14px] text-fg outline-none transition placeholder:text-fg3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60";

export const textareaClass =
  "glass-card min-h-[92px] w-full resize-y rounded-[18px] px-3.5 py-3 text-[14px] leading-relaxed text-fg outline-none transition placeholder:text-fg3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60";

export const primaryButtonClass =
  "pressable inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-accent-fill px-5 text-[13px] font-semibold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45";

export const secondaryButtonClass =
  "pressable glass-pill inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-fg hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45";

export const dangerButtonClass =
  "pressable glass-pill inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-warn hover:border-[var(--warn)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45";

export const linkClass =
  "rounded-sm font-medium text-accent underline underline-offset-2 hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function fieldDescribedBy(
  id: string,
  error?: string | null,
  hint?: string | null,
): string | undefined {
  const ids = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

interface FieldProps {
  id: string;
  label: string;
  error?: string | null;
  hint?: string | null;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}

export function Field({
  id,
  label,
  error,
  hint,
  optional = false,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[12px] font-semibold text-fg2">
          {label}
        </label>
        {optional && <span className="text-[11px] text-fg3">选填</span>}
      </div>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-[11.5px] leading-relaxed text-fg3">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[12px] leading-relaxed text-warn">
          {error}
        </p>
      )}
    </div>
  );
}

export function FormMessage({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "success" | "error";
  children: ReactNode;
  className?: string;
}) {
  if (!children) return null;
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "text-[12.5px] leading-relaxed",
        tone === "success" && "text-green",
        tone === "error" && "text-warn",
        tone === "info" && "text-fg2",
        className,
      )}
    >
      {children}
    </p>
  );
}
