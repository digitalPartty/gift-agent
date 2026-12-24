"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Sparkles } from "lucide-react";
import { BriefPanel } from "@/components/brief-panel";
import { ChatPanel } from "@/components/chat-panel";
import { TopBar } from "@/components/top-bar";
import { useGiftSession } from "@/hooks/use-gift-session";
import { cn } from "@/lib/utils";

type MobileTab = "chat" | "brief";

export function GiftWorkbench() {
  const {
    session,
    sendMessage,
    generateRecommendations,
    cancelGeneration,
    reset,
    readiness,
    readinessLoading,
    readinessError,
    refreshReadiness,
    toggleRecommendationFavorite,
  } = useGiftSession();
  const [mobileTab, setMobileTab] = useState<MobileTab>("chat");
  const [sessionKey, setSessionKey] = useState(0);
  const previousStage = useRef(session.brief.stage);

  useEffect(() => {
    const wasActive =
      previousStage.current === "interview" || previousStage.current === "generating";
    if (wasActive && (session.brief.stage === "ready" || session.brief.stage === "done")) {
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
    <div className="relative flex h-dvh flex-col overflow-hidden text-fg">
      <div aria-hidden="true" className="app-wall" />
      <TopBar onNewChat={handleReset} />

      <div className="flex min-h-0 flex-1 flex-col px-3 pb-3 sm:px-4 sm:pb-4 lg:px-6 lg:pb-6">
        <div
          className="glass-pill mx-auto mb-3 flex w-full max-w-[420px] shrink-0 items-center gap-1 rounded-full p-1 lg:hidden"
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
              "pressable flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              mobileTab === "chat"
                ? "bg-[var(--segment-active)] text-fg shadow-sm"
                : "text-fg2 hover:text-fg",
            )}
          >
            <MessageCircle className="size-4" strokeWidth={1.9} aria-hidden="true" />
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
              "pressable flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
              mobileTab === "brief"
                ? "bg-[var(--segment-active)] text-fg shadow-sm"
                : "text-fg2 hover:text-fg",
            )}
          >
            <Sparkles className="size-4" strokeWidth={1.9} aria-hidden="true" />
            提案
            {session.brief.recommendations.length > 0
              ? ` · ${session.brief.recommendations.length}`
              : ""}
          </button>
        </div>

        <main className="flex min-h-0 flex-1 gap-3 sm:gap-4 lg:gap-5">
          <section
            id="panel-chat"
            role="tabpanel"
            aria-labelledby="tab-chat"
            className={cn(
              "glass-panel min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[28px] lg:flex lg:w-[38%] lg:max-w-[460px] lg:min-w-[360px] lg:flex-none",
              mobileTab === "chat" ? "flex" : "hidden",
            )}
          >
            <ChatPanel
              session={session}
              onSend={sendMessage}
              chatReady={readiness?.chat_ready ?? false}
              readinessLoading={readinessLoading}
              readinessError={readinessError}
              onRefreshReadiness={() => {
                void refreshReadiness();
              }}
            />
          </section>
          <section
            id="panel-brief"
            role="tabpanel"
            aria-labelledby="tab-brief"
            className={cn(
              "glass-panel min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[28px] lg:flex",
              mobileTab === "brief" ? "flex" : "hidden",
            )}
          >
            <BriefPanel
              key={sessionKey}
              brief={session.brief}
              onGenerate={generateRecommendations}
              generationProgress={session.generationProgress}
              onCancelGeneration={cancelGeneration}
              readiness={readiness}
              readinessLoading={readinessLoading}
              readinessError={readinessError}
              isTyping={session.isTyping}
              onToggleFavorite={toggleRecommendationFavorite}
            />
          </section>
        </main>
      </div>
    </div>
  );
}
