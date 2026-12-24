"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { UserAvatar } from "@/components/auth/user-avatar";
import { useAuth } from "@/hooks/use-auth";
import { describeError } from "@/lib/api";
import { cn } from "@/lib/utils";

export function UserMenu() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const firstItemRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    const frame = window.requestAnimationFrame(() => firstItemRef.current?.focus());
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.cancelAnimationFrame(frame);
    };
  }, [open]);

  if (loading || !user) return null;

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setError("");
    try {
      await logout();
      setOpen(false);
      router.replace("/login");
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setOpen((current) => !current);
          setError("");
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`打开用户菜单，当前用户 ${user.display_name}`}
        className="pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full p-1 text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <UserAvatar user={user} size="sm" />
        <span className="hidden max-w-[112px] truncate text-[12.5px] font-medium text-fg2 lg:inline">
          {user.display_name}
        </span>
        <ChevronDown
          className={cn(
            "hidden size-4 shrink-0 text-fg3 transition-transform lg:inline",
            open && "rotate-180",
          )}
          strokeWidth={1.9}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="用户菜单"
          className="glass-card absolute right-0 z-50 mt-2 w-64 rounded-[20px] p-2"
        >
          <div className="px-2.5 py-2">
            <p className="truncate text-[13px] font-semibold text-fg">{user.display_name}</p>
            <p className="mt-0.5 truncate text-[11.5px] text-fg3">{user.email}</p>
          </div>
          <div className="my-1 h-px bg-[var(--ring-track)]" aria-hidden="true" />
          <Link
            ref={firstItemRef}
            href="/account"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center gap-2 rounded-[14px] px-2.5 text-[13px] font-medium text-fg2 hover:bg-[var(--glass-strong)] hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <UserRound className="size-4" strokeWidth={1.9} aria-hidden="true" />
            个人中心
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="pressable flex min-h-11 w-full items-center gap-2 rounded-[14px] px-2.5 text-left text-[13px] font-medium text-warn hover:bg-[var(--warn-soft)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
          >
            <LogOut className="size-4" strokeWidth={1.9} aria-hidden="true" />
            {loggingOut ? "正在退出…" : "退出登录"}
          </button>
          {error && (
            <p role="alert" className="px-2.5 pt-1 pb-1.5 text-[11.5px] leading-relaxed text-warn">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
