"use client";

import { useEffect, useRef, useState } from "react";
import { BriefPanel } from "@/components/brief-panel";
import { ChatPanel } from "@/components/chat-panel";
import { TopBar } from "@/components/top-bar";
import { useGiftSession } from "@/hooks/use-gift-session";
import { cn } from "@/lib/utils";

type MobileTab = "chat" | "brief";

export function GiftWorkbench() {
  const { session, sendMessage, reset } = useGiftSession();
  const [mobileTab, setMobileTab] = useState<MobileTab>("chat");
  const [sessionKey, setSessionKey] = useState(0);
  const previousStage = useRef(session.brief.stage);

  useEffect(() => {
    if (previousStage.current !== "done" && session.brief.stage === "done") {
      setMobileTab("brief");
    }
    previousStage.current = session.brief.stage;
  }, [session.brief.stage]);

  const handleReset = () => {
    reset();
    setSessionKey((key) => key + 1);
    setMobileTab("chat");
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-void text-fg">
      <TopBar onNewChat={handleReset} />

      <div
        className="flex shrink-0 border-b border-fg/10 bg-panel lg:hidden"
        role="tablist"
        aria-label="视图切换"
      >
        <button
          id="tab-chat"
          type="button"
          role="tab"
          aria-selected={mobileTab === "chat"}
          aria-controls="panel-chat"
          onClick={() => setMobileTab("chat")}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center border-b-2 px-4 font-mono text-[11px] tracking-[0.14em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
            mobileTab === "chat"
              ? "border-accent bg-accent/5 text-accent"
              : "border-transparent text-fg/55",
          )}
        >
          对话
        </button>
        <button
          id="tab-brief"
          type="button"
          role="tab"
          aria-selected={mobileTab === "brief"}
          aria-controls="panel-brief"
          onClick={() => setMobileTab("brief")}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center border-b-2 px-4 font-mono text-[11px] tracking-[0.14em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
            mobileTab === "brief"
              ? "border-accent bg-accent/5 text-accent"
              : "border-transparent text-fg/55",
          )}
        >
          提案
          {session.brief.recommendations.length > 0
            ? ` · ${session.brief.recommendations.length}`
            : ""}
        </button>
      </div>

      <main className="flex min-h-0 flex-1">
        <section
          id="panel-chat"
          role="tabpanel"
          aria-labelledby="tab-chat"
          className={cn(
            "min-h-0 min-w-0 flex-1 flex-col border-fg/10 lg:flex lg:w-[40%] lg:max-w-[480px] lg:flex-none lg:border-r",
            mobileTab === "chat" ? "flex" : "hidden",
          )}
        >
          <ChatPanel session={session} onSend={sendMessage} />
        </section>
        <section
          id="panel-brief"
          role="tabpanel"
          aria-labelledby="tab-brief"
          className={cn(
            "min-h-0 min-w-0 flex-1 flex-col lg:flex",
            mobileTab === "brief" ? "flex" : "hidden",
          )}
        >
          <BriefPanel key={sessionKey} brief={session.brief} />
        </section>
      </main>
    </div>
  );
}
