"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, LoaderCircle, MessageCircle, Sparkles, TriangleAlert } from "lucide-react";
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
  const isBusy = session.isTyping || session.isLoading || session.brief.stage === "generating";
  const hasStreamingMessage = session.messages.some((message) => message.id.startsWith("stream-"));

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [session.messages.length, session.isTyping, session.suggestions.length]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between px-5 pt-5 pb-1 sm:px-6">
        <div className="flex items-center gap-2">
          <MessageCircle className="size-4 text-accent" strokeWidth={1.9} aria-hidden="true" />
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-fg">对话</h2>
          <span className="text-[12px] font-medium text-fg3">{userTurns} 轮</span>
        </div>
        <span className="flex items-center gap-1.5 text-[11px] font-medium text-fg3">
          <span className="size-1.5 rounded-full bg-green" aria-hidden="true" />
          已连接
        </span>
      </div>

      <div
        ref={scrollRef}
        className="chat-scroll min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-6 sm:px-6"
      >
        <ol className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
          {session.messages.map((message) => (
            <ChatMessageItem key={message.id} message={message} />
          ))}
          {session.isLoading && (
            <li className="flex items-center gap-2 text-[13px] font-medium text-fg3" role="status">
              <LoaderCircle
                className="size-4 animate-spin text-accent motion-reduce:animate-none"
                strokeWidth={2}
                aria-hidden="true"
              />
              正在恢复上次对话…
            </li>
          )}
          {session.isTyping && !hasStreamingMessage && <TypingIndicator />}
        </ol>

        {session.error && (
          <div
            role="alert"
            className="glass-card mx-auto mt-4 flex w-full max-w-[560px] gap-2.5 rounded-[18px] px-3.5 py-3 text-[13px] leading-relaxed text-warn"
          >
            <TriangleAlert
              className="mt-0.5 size-4 shrink-0"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <p>{session.error}</p>
          </div>
        )}

        {session.brief.stage === "empty" && (
          <div className="mx-auto mt-6 w-full max-w-[560px]">
            <button
              type="button"
              onClick={() => onSend(DEMO_PROMPT)}
              disabled={isBusy}
              className="pressable glass-card group w-full rounded-[22px] px-4 py-3.5 text-left hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
            >
              <span className="flex items-center gap-2 text-[12px] font-semibold text-accent">
                <Sparkles className="size-4" strokeWidth={2} aria-hidden="true" />
                试试这个例子
              </span>
              <span className="mt-2 block text-[14.5px] leading-[1.65] text-fg">{DEMO_PROMPT}</span>
              <span className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium text-fg3 transition group-hover:text-accent">
                发送这条示例
                <ArrowRight className="size-3.5" strokeWidth={2} aria-hidden="true" />
              </span>
            </button>
          </div>
        )}
      </div>

      <Composer suggestions={session.suggestions} disabled={isBusy} onSend={onSend} />
    </div>
  );
}

function TypingIndicator() {
  return (
    <li className="flex items-start gap-2.5" role="status" aria-label="Gift Agent 正在输入">
      <span className="icon-tile mt-0.5 size-8 shrink-0 rounded-[10px]" aria-hidden="true">
        <Sparkles className="size-4" strokeWidth={2} />
      </span>
      <span className="bubble bubble-agent flex items-center gap-1.5 rounded-[20px] rounded-tl-[6px] px-4 py-3">
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className="typing-dot size-1.5 rounded-full bg-fg3"
            style={{ animationDelay: `${dot * 160}ms` }}
          />
        ))}
      </span>
    </li>
  );
}
