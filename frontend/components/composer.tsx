"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpIcon } from "@/components/icons";

interface ComposerProps {
  suggestions: string[];
  disabled: boolean;
  onSend: (text: string) => void;
}

export function Composer({ suggestions, disabled, onSend }: ComposerProps) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [value]);

  const submit = () => {
    const text = value.trim();
    if (!text || disabled) return;
    onSend(text);
    setValue("");
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  return (
    <div className="relative z-10 shrink-0 border-t border-fg/10 bg-panel/85 px-5 pt-3 pb-4 backdrop-blur-sm sm:px-7">
      {suggestions.length > 0 && (
        <div className="mx-auto mb-3 flex w-full max-w-[560px] flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onSend(suggestion)}
              disabled={disabled}
              className="flex min-h-11 items-center gap-2 rounded-[2px] border border-accent/25 bg-surface/60 px-3.5 py-2 text-left font-wenkai text-[14px] leading-snug text-fg/85 transition hover:border-accent/70 hover:bg-accent/10 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
            >
              <span className="font-mono text-[10px] text-accent/80" aria-hidden="true">
                ↳
              </span>
              {suggestion}
            </button>
          ))}
        </div>
      )}
      <form
        className="mx-auto w-full max-w-[560px]"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="composer-shell hud-corners flex items-end gap-2 rounded-[2px] border border-accent/20 bg-surface/70 p-2">
          <label htmlFor="chat-input" className="sr-only">
            说说 TA 的喜好
          </label>
          <textarea
            id="chat-input"
            ref={textareaRef}
            rows={1}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
            placeholder="输入线索… 再说说 TA 的喜好"
            className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 text-[15px] leading-relaxed text-fg outline-none placeholder:text-fg/55"
          />
          <button
            type="submit"
            disabled={disabled || !value.trim()}
            aria-label="发送"
            className="send-glow flex size-11 shrink-0 items-center justify-center rounded-[2px] bg-accent text-void transition hover:bg-accent/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-30"
          >
            <ArrowUpIcon className="size-4" />
          </button>
        </div>
        <p className="mt-2 font-mono text-[10px] tracking-[0.08em] text-fg/55">
          ENTER ↵ 发送 · SHIFT+ENTER 换行
        </p>
      </form>
    </div>
  );
}
