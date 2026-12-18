"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";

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
    <div className="shrink-0 px-4 pt-2 pb-4 sm:px-6 sm:pb-5">
      {suggestions.length > 0 && (
        <div className="mx-auto mb-3 w-full max-w-[560px]">
          <p className="mb-2 flex items-center gap-1.5 px-1 text-[11px] font-medium text-fg3">
            <Sparkles className="size-3.5 text-accent" strokeWidth={2} aria-hidden="true" />
            可以这样回
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => onSend(suggestion)}
                disabled={disabled}
                className="pressable glass-pill min-h-11 rounded-full px-4 py-2 text-left text-[13.5px] leading-snug font-medium text-fg hover:border-[var(--accent)] hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}

      <form
        className="mx-auto w-full max-w-[560px]"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="composer-shell glass-pill flex items-end gap-2 rounded-[26px] p-1.5 pl-4">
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
            placeholder="再说说 TA 的喜好…"
            className="max-h-32 min-h-11 flex-1 resize-none bg-transparent px-1 py-2.5 text-[15px] leading-relaxed text-fg outline-none placeholder:text-fg3"
          />
          <button
            type="submit"
            disabled={disabled || !value.trim()}
            aria-label="发送"
            className="pressable flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-fill text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowUp className="size-[18px]" strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-2 px-2 text-[11px] text-fg3">按 Enter 发送 · Shift + Enter 换行</p>
      </form>
    </div>
  );
}
