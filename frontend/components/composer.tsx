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
    <div className="shrink-0 border-t border-ink/10 px-5 pt-3 pb-4 sm:px-7">
      {suggestions.length > 0 && (
        <div className="mx-auto mb-3 flex w-full max-w-[560px] flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => onSend(suggestion)}
              disabled={disabled}
              className="min-h-11 rounded-full border border-ink/15 bg-paper px-3.5 py-2 text-left font-wenkai text-[14px] leading-snug text-ink/80 transition hover:border-ink/40 hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50"
            >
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
        <div className="flex items-end gap-2 rounded-[3px] border border-ink/15 bg-paper-lift p-2 transition focus-within:border-ink/45">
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
            className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink/65"
          />
          <button
            type="submit"
            disabled={disabled || !value.trim()}
            aria-label="发送"
            className="flex size-11 shrink-0 items-center justify-center rounded-[2px] bg-ink text-paper transition hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ArrowUpIcon className="size-4" />
          </button>
        </div>
        <p className="mt-2 font-mono text-[10px] text-ink/65">Enter 发送 · Shift+Enter 换行</p>
      </form>
    </div>
  );
}
