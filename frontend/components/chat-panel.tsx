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

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [session.messages.length, session.isTyping, session.suggestions.length]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper">
      <div
        ref={scrollRef}
        className="chat-scroll min-h-0 flex-1 overflow-y-auto px-5 pt-6 pb-6 sm:px-7"
      >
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
              className="group w-full rounded-[3px] border border-dashed border-ink/25 px-4 py-3 text-left transition hover:border-ink/50 hover:bg-white/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50"
            >
              <span className="block font-mono text-[10px] tracking-[0.16em] text-ink/65">
                试试这个例子
              </span>
              <span className="mt-1.5 block font-wenkai text-[16px] leading-relaxed text-ink/85">
                {DEMO_PROMPT}
              </span>
              <span className="mt-1 block font-mono text-[10px] text-ink/65">点击直接发送 →</span>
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
      <span className="flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-ink/65">
        <span className="inline-block size-[5px] bg-apricot" aria-hidden="true" />
        GIFT AGENT
      </span>
      <span className="flex items-center gap-1.5 py-1.5" aria-label="正在输入">
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            className="typing-dot size-1.5 rounded-full bg-ink/60"
            style={{ animationDelay: `${dot * 160}ms` }}
          />
        ))}
      </span>
    </li>
  );
}
