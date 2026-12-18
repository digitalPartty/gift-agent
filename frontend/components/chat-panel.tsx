"use client";

import { useEffect, useRef } from "react";
import { ChatMessageItem } from "@/components/chat-message";
import { Composer } from "@/components/composer";
import type { GiftSessionState } from "@/hooks/use-gift-session";
import { DEMO_PROMPT } from "@/lib/mock-data";

interface ChatPanelProps {
  session: GiftSessionState;
  onSend: (text: string) => void;
}

export function ChatPanel({ session, onSend }: ChatPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const userTurns = session.messages.filter((message) => message.role === "user").length;

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [session.messages.length, session.isTyping, session.suggestions.length]);

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-panel">
      <div
        aria-hidden="true"
        className="dot-matrix pointer-events-none absolute inset-0 opacity-60"
      />
      <div
        ref={scrollRef}
        className="chat-scroll relative z-10 min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-6 sm:px-7"
      >
        <div className="mx-auto mb-6 flex w-full max-w-[560px] items-center justify-between border-b border-fg/10 pb-3 font-mono text-[10px] tracking-[0.18em] text-fg/55">
          <span className="flex items-center gap-2">
            <span
              className="size-1.5 rounded-full bg-accent shadow-[0_0_8px_var(--color-accent)]"
              aria-hidden="true"
            />
            CONVERSATION // 对话
          </span>
          <span>{String(userTurns).padStart(2, "0")} TURNS</span>
        </div>

        <ol className="mx-auto flex w-full max-w-[560px] flex-col gap-5">
          {session.messages.map((message) => (
            <ChatMessageItem key={message.id} message={message} />
          ))}
          {session.isTyping && <TypingIndicator />}
        </ol>

        {session.brief.stage === "empty" && (
          <div className="mx-auto mt-6 w-full max-w-[560px]">
            <button
              type="button"
              onClick={() => onSend(DEMO_PROMPT)}
              disabled={session.isTyping}
              className="hud-corners group w-full rounded-[2px] border border-dashed border-accent/30 bg-surface/50 px-4 py-3 text-left transition hover:border-accent/70 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
            >
              <span className="flex items-center justify-between gap-3 font-mono text-[10px] tracking-[0.16em] text-accent/90">
                <span>SAMPLE INPUT // 试试这个例子</span>
                <span className="text-fg/55 transition group-hover:text-accent">SEND →</span>
              </span>
              <span className="mt-2 block font-wenkai text-[16px] leading-relaxed text-fg/85">
                {DEMO_PROMPT}
              </span>
            </button>
          </div>
        )}
      </div>
      <Composer suggestions={session.suggestions} disabled={session.isTyping} onSend={onSend} />
    </div>
  );
}

function TypingIndicator() {
  return (
    <li className="flex flex-col gap-1.5" aria-live="polite">
      <span className="flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-accent/85">
        <span
          className="inline-block size-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none"
          aria-hidden="true"
        />
        AGENT // 思考中
      </span>
      <span className="flex items-center gap-1.5 py-1.5" aria-label="正在输入">
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className="typing-dot size-1.5 rounded-full bg-accent"
            style={{ animationDelay: `${dot * 160}ms` }}
          />
        ))}
      </span>
    </li>
  );
}
