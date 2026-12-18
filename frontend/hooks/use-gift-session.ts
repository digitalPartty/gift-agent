"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatMessage, GiftBrief, ProfileField } from "@/types/api";
import { MOCK_STEPS } from "@/lib/mock-chat";
import {
  DEMO_BRIEF,
  DEMO_MESSAGES,
  DEMO_RECOMMENDATIONS,
  EMPTY_BRIEF,
  EMPTY_GREETING,
} from "@/lib/mock-data";

export interface GiftSessionState {
  messages: ChatMessage[];
  brief: GiftBrief;
  suggestions: string[];
  isTyping: boolean;
  turn: number;
}

const DEMO_SESSION: GiftSessionState = {
  messages: DEMO_MESSAGES,
  brief: DEMO_BRIEF,
  suggestions: [],
  isTyping: false,
  turn: -1,
};

const NEW_SESSION: GiftSessionState = {
  messages: [EMPTY_GREETING],
  brief: EMPTY_BRIEF,
  suggestions: [],
  isTyping: false,
  turn: 0,
};

const BRIEF_HEADER = {
  title: "给小周的生日礼物",
  recipient: "小周",
  meta: ["生日", "预算 ¥500 以内"],
};

function mergeFields(existing: ProfileField[], incoming: ProfileField[]): ProfileField[] {
  const byId = new Map(existing.map((field) => [field.id, field]));
  for (const field of incoming) byId.set(field.id, field);
  return [...byId.values()];
}

/**
 * Frontend-only demo session. It mirrors the shape of the planned SSE API so
 * `sendMessage` can later be swapped for a real stream without touching the UI.
 */
export function useGiftSession() {
  const [session, setSession] = useState<GiftSessionState>(DEMO_SESSION);
  const sessionRef = useRef(session);
  const timeoutsRef = useRef<number[]>([]);
  const idRef = useRef(0);

  const commit = useCallback((updater: (prev: GiftSessionState) => GiftSessionState) => {
    const next = updater(sessionRef.current);
    sessionRef.current = next;
    setSession(next);
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timeoutsRef.current) window.clearTimeout(id);
    timeoutsRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timeoutsRef.current = timeoutsRef.current.filter((timer) => timer !== id);
      fn();
    }, ms);
    timeoutsRef.current.push(id);
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const nextMessageId = useCallback(() => {
    idRef.current += 1;
    return `msg-${idRef.current}`;
  }, []);

  const sendMessage = useCallback(
    (raw: string) => {
      const text = raw.trim();
      if (!text || sessionRef.current.isTyping) return;

      const current = sessionRef.current;
      const userMessage: ChatMessage = { id: nextMessageId(), role: "user", content: text };
      commit((prev) => ({
        ...prev,
        messages: [...prev.messages, userMessage],
        suggestions: [],
        isTyping: true,
      }));

      if (current.turn < 0) {
        schedule(() => {
          commit((prev) => ({
            ...prev,
            isTyping: false,
            messages: [
              ...prev.messages,
              {
                id: nextMessageId(),
                role: "agent",
                content: "这是演示对话。点右上角「新对话」，可以重新聊一次完整流程。",
              },
            ],
          }));
        }, 600);
        return;
      }

      const step = MOCK_STEPS[current.turn];
      if (!step) {
        schedule(() => {
          commit((prev) => ({
            ...prev,
            isTyping: false,
            messages: [
              ...prev.messages,
              {
                id: nextMessageId(),
                role: "agent",
                content: "演示对话到这里就结束了。接上后端后，我会按你的新要求重新检索。",
              },
            ],
          }));
        }, 600);
        return;
      }

      schedule(() => {
        commit((prev) => ({
          ...prev,
          isTyping: false,
          suggestions: step.suggestions,
          turn: prev.turn + 1,
          messages: [...prev.messages, { id: nextMessageId(), role: "agent", content: step.reply }],
          brief: {
            ...prev.brief,
            ...(prev.turn === 0 ? BRIEF_HEADER : {}),
            fields: mergeFields(prev.brief.fields, step.fields),
            missing: step.missing,
            stage: step.final ? "generating" : "interview",
            progress: step.final ? step.progress : undefined,
            recommendations: step.final ? [] : prev.brief.recommendations,
          },
        }));

        if (step.final) {
          schedule(() => {
            commit((prev) => ({
              ...prev,
              brief: {
                ...prev.brief,
                stage: "done",
                progress: undefined,
                recommendations: DEMO_RECOMMENDATIONS,
              },
            }));
          }, 1500);
        }
      }, 800);
    },
    [commit, nextMessageId, schedule],
  );

  const reset = useCallback(() => {
    clearTimers();
    idRef.current = 0;
    commit(() => NEW_SESSION);
  }, [clearTimers, commit]);

  return { session, sendMessage, reset };
}
