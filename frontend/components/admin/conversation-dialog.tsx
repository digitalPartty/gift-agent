"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, RefreshCw, X } from "lucide-react";
import { AdminDialog } from "@/components/admin/admin-dialog";
import { STAGE_LABELS, formatDate } from "@/lib/admin-format";
import { describeError, getAdminConversation } from "@/lib/api";
import type { ConversationDetail } from "@/types/api";

interface ConversationDialogProps {
  token: string;
  conversationId: string;
  onClose: () => void;
}

export function ConversationDialog({ token, conversationId, onClose }: ConversationDialogProps) {
  const [detail, setDetail] = useState<ConversationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      setDetail(null);
      try {
        const result = await getAdminConversation(token, conversationId);
        if (!cancelled) setDetail(result);
      } catch (fetchError) {
        if (!cancelled) setError(describeError(fetchError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, conversationId, reloadKey]);

  return (
    <AdminDialog onClose={onClose} labelledBy="conversation-dialog-title">
      <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[var(--glass-border)] bg-[var(--glass-strong)] px-5 py-5 backdrop-blur-xl sm:px-7">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-accent">会话记录</p>
          <h2
            id="conversation-dialog-title"
            className="mt-1 truncate text-[22px] font-semibold tracking-[-0.03em] sm:text-[26px]"
          >
            {detail?.title ?? "查看会话"}
          </h2>
          {detail && (
            <div className="mt-2 flex flex-wrap gap-2 text-[11.5px] text-fg2">
              <span className="glass-pill rounded-full px-2.5 py-1">
                {STAGE_LABELS[detail.stage]}
              </span>
              <span className="glass-pill rounded-full px-2.5 py-1">
                更新于 {formatDate(detail.updated_at)}
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭会话详情"
          className="pressable glass-pill inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <X className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
        </button>
      </header>

      <div className="px-5 py-5 sm:px-7">
        {loading && (
          <p role="status" className="flex items-center gap-2 text-[13px] text-fg2">
            <LoaderCircle
              className="size-4 animate-spin text-accent motion-reduce:animate-none"
              strokeWidth={2}
              aria-hidden="true"
            />
            正在读取会话…
          </p>
        )}
        {error && (
          <div role="alert" className="rounded-[18px] bg-[var(--warn-soft)] px-4 py-3 text-warn">
            <p className="text-[13px] leading-relaxed">读取失败：{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="pressable mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--glass-strong)] px-4 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <RefreshCw className="size-3.5" strokeWidth={2} aria-hidden="true" />
              重新读取
            </button>
          </div>
        )}
        {detail && (
          <div className="space-y-7">
            <section aria-labelledby="conversation-known-heading">
              <h3
                id="conversation-known-heading"
                className="text-[14px] font-semibold tracking-[-0.01em]"
              >
                已知线索
                <span className="ml-2 text-[11px] font-medium text-fg3">
                  {detail.brief.fields.length} 条
                </span>
              </h3>
              {detail.brief.fields.length === 0 ? (
                <p className="mt-2 text-[13px] text-fg3">这次会话还没有提取到画像线索。</p>
              ) : (
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {detail.brief.fields.map((field) => (
                    <li key={field.id} className="glass-card rounded-[16px] px-3.5 py-3">
                      <p className="text-[11px] text-fg3">{field.label}</p>
                      <p className="mt-0.5 text-[14px] font-semibold text-fg">{field.value}</p>
                      <p className="mt-1 text-[12px] leading-relaxed text-fg2">「{field.quote}」</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="conversation-messages-heading">
              <h3
                id="conversation-messages-heading"
                className="text-[14px] font-semibold tracking-[-0.01em]"
              >
                对话
                <span className="ml-2 text-[11px] font-medium text-fg3">
                  {detail.messages.length} 条消息
                </span>
              </h3>
              <ol className="mt-3 space-y-3">
                {detail.messages.map((message) => (
                  <li
                    key={message.id}
                    className={
                      message.role === "user"
                        ? "ml-auto max-w-[88%] rounded-[18px] rounded-br-[6px] bg-[var(--bubble-user)] px-4 py-3 text-[14px] leading-relaxed text-white"
                        : "glass-card max-w-[92%] rounded-[18px] rounded-tl-[6px] px-4 py-3"
                    }
                  >
                    <p
                      className={
                        message.role === "user"
                          ? "text-[11px] font-medium text-white/75"
                          : "text-[11px] font-medium text-fg3"
                      }
                    >
                      {message.role === "user" ? "用户" : "Gift Agent"}
                    </p>
                    <p
                      className={
                        message.role === "user"
                          ? "mt-1 text-[14px] leading-relaxed whitespace-pre-wrap"
                          : "mt-1 text-[14px] leading-relaxed whitespace-pre-wrap text-fg"
                      }
                    >
                      {message.content}
                    </p>
                  </li>
                ))}
              </ol>
            </section>

            <section aria-labelledby="conversation-recs-heading">
              <h3
                id="conversation-recs-heading"
                className="text-[14px] font-semibold tracking-[-0.01em]"
              >
                推荐结果
                <span className="ml-2 text-[11px] font-medium text-fg3">
                  {detail.brief.recommendations.length} 个
                </span>
              </h3>
              {detail.brief.recommendations.length === 0 ? (
                <p className="mt-2 text-[13px] text-fg3">这次会话尚未生成推荐。</p>
              ) : (
                <ol className="mt-3 space-y-3">
                  {detail.brief.recommendations.map((recommendation, index) => (
                    <li
                      key={recommendation.gift_id}
                      className="glass-card rounded-[20px] px-4 py-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] text-fg3">
                            {index + 1} · {recommendation.category}
                          </p>
                          <h4 className="mt-1 text-[16px] font-semibold tracking-[-0.02em]">
                            {recommendation.name}
                          </h4>
                        </div>
                        <span className="shrink-0 text-[14px] font-semibold">
                          ¥{recommendation.price}
                        </span>
                      </div>
                      <p className="mt-2 text-[13px] leading-relaxed text-fg2">
                        {recommendation.reason}
                      </p>
                      <p className="mt-2 rounded-[12px] bg-[var(--warn-soft)] px-3 py-2 text-[12.5px] leading-relaxed text-warn">
                        避雷：{recommendation.caution}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        )}
      </div>
    </AdminDialog>
  );
}
