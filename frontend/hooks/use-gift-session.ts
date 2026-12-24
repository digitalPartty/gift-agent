"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  createFavorite,
  createConversation,
  deleteFavorite,
  describeError,
  generateConversationRecommendations,
  getConversation,
  getReadiness,
  listConversations,
  readSseStream,
  sendConversationMessage,
} from "@/lib/api";
import { EMPTY_BRIEF, EMPTY_GREETING } from "@/lib/mock-data";
import type {
  ChatMessage,
  DoneEvent,
  ErrorEvent,
  GiftBrief,
  ProgressEvent,
  Readiness,
  Recommendation,
  StageEvent,
  TokenEvent,
} from "@/types/api";

export interface GiftSessionState {
  messages: ChatMessage[];
  brief: GiftBrief;
  suggestions: string[];
  isTyping: boolean;
  isLoading: boolean;
  error: string | null;
  turn: number;
  generationProgress: ProgressEvent[];
}

const EMPTY_SESSION: GiftSessionState = {
  messages: [EMPTY_GREETING],
  brief: EMPTY_BRIEF,
  suggestions: [],
  isTyping: false,
  isLoading: false,
  error: null,
  turn: 0,
  generationProgress: [],
};

function stateFromDetail(detail: Awaited<ReturnType<typeof getConversation>>): GiftSessionState {
  const messages = detail.messages.length > 0 ? detail.messages : [EMPTY_GREETING];
  return {
    messages,
    brief: detail.brief,
    suggestions: detail.suggestions,
    isTyping: false,
    isLoading: false,
    error: null,
    turn: detail.messages.filter((message) => message.role === "user").length,
    generationProgress: [],
  };
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function replaceConversationQuery(id: string | null): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("conversation", id);
  else url.searchParams.delete("conversation");
  window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
}

/**
 * Real conversation session backed by the FastAPI SSE API. The first message
 * creates a conversation lazily; a refresh restores the most recent one.
 */
export function useGiftSession() {
  const [session, setSession] = useState<GiftSessionState>({
    ...EMPTY_SESSION,
    isLoading: true,
  });
  const sessionRef = useRef(session);
  const conversationIdRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const generationRef = useRef(0);
  const idRef = useRef(0);
  const generateRecommendationsRef = useRef<() => void>(() => {});
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [readinessLoading, setReadinessLoading] = useState(true);
  const [readinessError, setReadinessError] = useState<string | null>(null);
  const readinessRef = useRef<Readiness | null>(null);
  const readinessRequestRef = useRef(0);

  const commit = useCallback((updater: (prev: GiftSessionState) => GiftSessionState) => {
    const next = updater(sessionRef.current);
    sessionRef.current = next;
    setSession(next);
  }, []);

  const refreshReadiness = useCallback(async () => {
    const request = readinessRequestRef.current + 1;
    readinessRequestRef.current = request;
    setReadinessLoading(true);
    setReadinessError(null);
    try {
      const next = await getReadiness();
      if (readinessRequestRef.current !== request) return;
      readinessRef.current = next;
      setReadiness(next);
    } catch (error) {
      if (readinessRequestRef.current !== request) return;
      readinessRef.current = null;
      setReadiness(null);
      setReadinessError(describeError(error));
    } finally {
      if (readinessRequestRef.current === request) setReadinessLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshReadiness();
  }, [refreshReadiness]);

  useEffect(() => {
    const generation = generationRef.current;
    let cancelled = false;
    const requestedId =
      typeof window === "undefined"
        ? null
        : new URLSearchParams(window.location.search).get("conversation")?.trim() || null;

    void (async () => {
      try {
        let detail;
        if (requestedId) {
          detail = await getConversation(requestedId);
        } else {
          const latest = await listConversations(1, 0);
          const first = latest.items[0];
          if (!first) {
            if (!cancelled && generation === generationRef.current) {
              commit((prev) => ({ ...prev, isLoading: false }));
            }
            return;
          }
          detail = await getConversation(first.id);
        }
        if (cancelled || generation !== generationRef.current) return;
        conversationIdRef.current = detail.id;
        commit(() => stateFromDetail(detail));
        replaceConversationQuery(detail.id);
      } catch (error) {
        if (cancelled || generation !== generationRef.current) return;
        commit((prev) => ({
          ...prev,
          isLoading: false,
          error: requestedId
            ? `无法打开指定对话：${describeError(error)}。请确认该对话存在且属于当前账号。`
            : `无法恢复上次对话：${describeError(error)}。请确认后端服务已启动。`,
        }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [commit]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const sendMessage = useCallback(
    (raw: string) => {
      const text = raw.trim();
      const current = sessionRef.current;
      if (!text || current.isTyping || current.isLoading || current.brief.stage === "generating") {
        return;
      }
      if (!readinessRef.current?.chat_ready) {
        commit((prev) => ({
          ...prev,
          error: "还不能开始对话：请先确认已配置一个可用的模型。",
        }));
        return;
      }

      const generation = generationRef.current;
      idRef.current += 1;
      const localUserMessage: ChatMessage = {
        id: `local-user-${idRef.current}`,
        role: "user",
        content: text,
      };
      commit((prev) => ({
        ...prev,
        messages: [...prev.messages, localUserMessage],
        suggestions: [],
        error: null,
        isTyping: true,
      }));

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      void (async () => {
        let sawDone = false;
        let autoGenerate = false;
        try {
          let conversationId = conversationIdRef.current;
          if (!conversationId) {
            const created = await createConversation();
            if (generation !== generationRef.current) return;
            conversationId = created.id;
            conversationIdRef.current = conversationId;
            replaceConversationQuery(conversationId);
          }

          const response = await sendConversationMessage(conversationId, text, controller.signal);
          for await (const sse of readSseStream(response)) {
            if (generation !== generationRef.current) return;
            if (sse.event === "stage") {
              const payload = sse.data as StageEvent;
              commit((prev) => ({
                ...prev,
                brief: payload.brief,
                isTyping: true,
              }));
            } else if (sse.event === "token") {
              const payload = sse.data as TokenEvent;
              const streamId = `stream-${payload.message_id}`;
              commit((prev) => {
                const index = prev.messages.findIndex((message) => message.id === streamId);
                if (index >= 0) {
                  const messages = [...prev.messages];
                  const existing = messages[index];
                  if (existing) {
                    messages[index] = { ...existing, content: existing.content + payload.delta };
                  }
                  return { ...prev, messages };
                }
                return {
                  ...prev,
                  messages: [
                    ...prev.messages,
                    { id: streamId, role: "agent", content: payload.delta },
                  ],
                };
              });
            } else if (sse.event === "recommendation") {
              const recommendation = sse.data as Recommendation;
              commit((prev) => {
                if (
                  prev.brief.recommendations.some(
                    (item) =>
                      item.id === recommendation.id || item.gift_id === recommendation.gift_id,
                  )
                ) {
                  return prev;
                }
                return {
                  ...prev,
                  brief: {
                    ...prev.brief,
                    stage: "generating",
                    recommendations: [...prev.brief.recommendations, recommendation],
                  },
                };
              });
            } else if (sse.event === "done") {
              const payload = sse.data as DoneEvent;
              sawDone = true;
              autoGenerate = payload.auto_generate === true;
              commit((prev) => {
                const messages = prev.messages.filter(
                  (message) => !message.id.startsWith("stream-"),
                );
                return {
                  ...prev,
                  messages: [...messages, payload.message],
                  brief: payload.brief,
                  suggestions: payload.suggestions,
                  isTyping: false,
                  error: null,
                  turn: prev.turn + 1,
                };
              });
            } else if (sse.event === "error") {
              const payload = sse.data as ErrorEvent;
              throw new Error(payload.detail || "生成回复时出了点问题");
            }
          }
          if (!sawDone) {
            throw new Error("连接提前结束，请再发送一次");
          }
          if (autoGenerate) {
            generateRecommendationsRef.current();
          }
        } catch (error) {
          if (isAbortError(error) || generation !== generationRef.current) return;
          commit((prev) => ({
            ...prev,
            isTyping: false,
            messages: prev.messages.filter((message) => !message.id.startsWith("stream-")),
            error: `${describeError(error)}。可以再发送一次，或点右上角「新对话」重新开始。`,
          }));
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
        }
      })();
    },
    [commit],
  );

  const generateRecommendations = useCallback(() => {
    const current = sessionRef.current;
    const conversationId = conversationIdRef.current;
    if (!conversationId || current.brief.stage !== "ready" || current.isTyping) return;
    if (!readinessRef.current?.recommendation_ready) {
      commit((prev) => ({
        ...prev,
        error: "还不能生成推荐：请先配置可用的模型与搜索。",
      }));
      return;
    }

    const generation = generationRef.current;
    commit((prev) => ({
      ...prev,
      error: null,
      suggestions: [],
      brief: {
        ...prev.brief,
        stage: "generating",
        progress: "正在联网搜索并整理送礼策略…",
        recommendations: [],
        coach: null,
      },
      generationProgress: [],
    }));

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    void (async () => {
      let sawDone = false;
      try {
        const response = await generateConversationRecommendations(
          conversationId,
          controller.signal,
        );
        for await (const sse of readSseStream(response)) {
          if (generation !== generationRef.current) return;
          if (sse.event === "stage") {
            const payload = sse.data as StageEvent;
            commit((prev) => ({ ...prev, brief: payload.brief }));
          } else if (sse.event === "progress") {
            const payload = sse.data as ProgressEvent;
            commit((prev) => ({
              ...prev,
              generationProgress: [...prev.generationProgress, payload],
            }));
          } else if (sse.event === "recommendation") {
            const recommendation = sse.data as Recommendation;
            commit((prev) => {
              if (
                prev.brief.recommendations.some(
                  (item) =>
                    item.id === recommendation.id || item.gift_id === recommendation.gift_id,
                )
              ) {
                return prev;
              }
              return {
                ...prev,
                brief: {
                  ...prev.brief,
                  stage: "generating",
                  recommendations: [...prev.brief.recommendations, recommendation],
                },
              };
            });
          } else if (sse.event === "done") {
            const payload = sse.data as DoneEvent;
            sawDone = true;
            commit((prev) => ({
              ...prev,
              messages: [...prev.messages, payload.message],
              brief: payload.brief,
              suggestions: payload.suggestions,
              error: null,
              generationProgress: [],
            }));
          } else if (sse.event === "error") {
            const payload = sse.data as ErrorEvent;
            throw new Error(payload.detail || "生成礼物推荐失败了");
          }
        }
        if (!sawDone) {
          throw new Error("连接提前结束，请再点一次「生成礼物推荐」");
        }
      } catch (error) {
        if (isAbortError(error) || generation !== generationRef.current) return;
        commit((prev) => ({
          ...prev,
          brief: {
            ...prev.brief,
            stage: "ready",
            progress: undefined,
            recommendations: [],
            coach: null,
          },
          generationProgress: [],
          error: `${describeError(error)}。可以再点一次「生成礼物推荐」。`,
        }));
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    })();
  }, [commit]);

  useEffect(() => {
    generateRecommendationsRef.current = generateRecommendations;
  }, [generateRecommendations]);

  const cancelGeneration = useCallback(() => {
    if (sessionRef.current.brief.stage !== "generating") return;
    abortRef.current?.abort();
    abortRef.current = null;
    generationRef.current += 1;
    commit((prev) => ({
      ...prev,
      error: null,
      generationProgress: [],
      brief: {
        ...prev.brief,
        stage: "ready",
        progress: undefined,
        recommendations: [],
        coach: null,
      },
    }));
  }, [commit]);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    generationRef.current += 1;
    conversationIdRef.current = null;
    replaceConversationQuery(null);
    commit(() => ({ ...EMPTY_SESSION }));
  }, [commit]);

  const toggleRecommendationFavorite = useCallback(
    async (recommendationId: string) => {
      const recommendation = sessionRef.current.brief.recommendations.find(
        (item) => item.id === recommendationId,
      );
      if (!recommendation) throw new Error("推荐不存在或已更新");

      if (recommendation.favorite_id) {
        try {
          await deleteFavorite(recommendation.favorite_id);
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 404)) throw error;
        }
        commit((prev) => ({
          ...prev,
          brief: {
            ...prev.brief,
            recommendations: prev.brief.recommendations.map((item) =>
              item.id === recommendationId ? { ...item, favorite_id: null } : item,
            ),
          },
        }));
        return;
      }

      const favorite = await createFavorite({
        target_type: "recommendation",
        target_id: recommendation.id,
      });
      commit((prev) => ({
        ...prev,
        brief: {
          ...prev.brief,
          recommendations: prev.brief.recommendations.map((item) =>
            item.id === recommendationId ? { ...item, favorite_id: favorite.id } : item,
          ),
        },
      }));
    },
    [commit],
  );

  return {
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
  };
}
