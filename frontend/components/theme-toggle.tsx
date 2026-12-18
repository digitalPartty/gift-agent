"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useMounted } from "@/hooks/use-mounted";
import { cn } from "@/lib/utils";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const isDark = mounted && resolvedTheme === "dark";

  return (
    <div
      className="glass-pill flex items-center gap-0.5 rounded-full p-1"
      role="group"
      aria-label="主题切换"
    >
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-label="亮色主题"
        title="亮色主题"
        aria-pressed={mounted ? !isDark : undefined}
        className={cn(
          "pressable flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          mounted && !isDark
            ? "bg-[var(--segment-active)] text-fg shadow-sm"
            : "text-fg3 hover:text-fg",
        )}
      >
        <Sun className="size-[18px]" strokeWidth={1.8} />
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-label="暗色主题"
        title="暗色主题"
        aria-pressed={mounted ? isDark : undefined}
        className={cn(
          "pressable flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          mounted && isDark
            ? "bg-[var(--segment-active)] text-fg shadow-sm"
            : "text-fg3 hover:text-fg",
        )}
      >
        <Moon className="size-[18px]" strokeWidth={1.8} />
      </button>
    </div>
  );
}
