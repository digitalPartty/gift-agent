"use client";

import { useCallback, useState } from "react";
import { Eye, Search } from "lucide-react";
import {
  CONTROL_CLASS,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PanelHeader,
  STAGE_CLASS,
  STAGE_FILTERS,
  type ConversationStageFilter,
} from "@/components/admin/admin-shared";
import { useAdminPage } from "@/hooks/use-admin-page";
import { STAGE_LABELS, formatDate } from "@/lib/admin-format";
import { listAdminConversations } from "@/lib/api";

export function ConversationsPanel({
  token,
  onUnauthorized,
  query,
  stage,
  onFilterChange,
  onOpenConversation,
}: {
  token: string;
  onUnauthorized: () => void;
  query: string;
  stage: ConversationStageFilter;
  onFilterChange: (query: string, stage: ConversationStageFilter) => void;
  onOpenConversation: (id: string) => void;
}) {
  const [queryDraft, setQueryDraft] = useState(query);
  const [stageDraft, setStageDraft] = useState(stage);

  const load = useCallback(
    (authToken: string) =>
      listAdminConversations(authToken, {
        query,
        stage: stage === "all" ? undefined : stage,
        limit: 100,
      }),
    [query, stage],
  );
  const { data, loading, error, reload } = useAdminPage({
    token,
    key: `${query}:${stage}`,
    load,
    onUnauthorized,
  });
  const conversations = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <section aria-labelledby="conversations-heading">
      <PanelHeader
        titleId="conversations-heading"
        eyebrow="记录"
        title="会话记录"
        description={`共 ${total} 次会话。点开可查看画像、原始对话和当时给出的推荐。`}
      />

      <form
        className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center"
        onSubmit={(event) => {
          event.preventDefault();
          onFilterChange(queryDraft.trim(), stageDraft);
        }}
      >
        <label htmlFor="conversation-search" className="sr-only">
          搜索会话
        </label>
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg3"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <input
            id="conversation-search"
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="搜索会话标题"
            className={`${CONTROL_CLASS} pl-10`}
          />
        </div>
        <label htmlFor="conversation-stage-filter" className="sr-only">
          会话阶段
        </label>
        <select
          id="conversation-stage-filter"
          value={stageDraft}
          onChange={(event) => setStageDraft(event.target.value as ConversationStageFilter)}
          className={`${CONTROL_CLASS} sm:w-40`}
        >
          <option value="all">全部阶段</option>
          {STAGE_FILTERS.map((item) => (
            <option key={item} value={item}>
              {STAGE_LABELS[item]}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-5 text-[13px] font-medium text-fg hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          筛选
        </button>
      </form>

      {error ? (
        <ErrorBlock message={`会话记录加载失败：${error}`} onRetry={reload} />
      ) : loading ? (
        <LoadingBlock label="正在加载会话记录…" />
      ) : conversations.length === 0 ? (
        <EmptyBlock
          title="没有匹配的会话"
          description="调整筛选条件，或等用户在前台完成一次对话后再回来查看。"
        />
      ) : (
        <>
          <div className="mt-5 overflow-x-auto rounded-[20px] border border-[var(--glass-border)]">
            <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
              <thead className="bg-[var(--accent-soft)] text-[11px] font-semibold text-fg2">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    会话
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    收礼人
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    阶段
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    消息
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    推荐
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    更新时间
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {conversations.map((conversation) => (
                  <tr key={conversation.id} className="border-t border-[var(--glass-border)]">
                    <td className="max-w-[280px] px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => onOpenConversation(conversation.id)}
                        className="pressable max-w-full truncate rounded-full text-left font-medium text-fg hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {conversation.title}
                      </button>
                    </td>
                    <td className="px-4 py-3.5 text-fg2">
                      {conversation.recipient_name ?? "未命名"}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${STAGE_CLASS[conversation.stage]}`}
                      >
                        {STAGE_LABELS[conversation.stage]}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-fg2">{conversation.message_count}</td>
                    <td className="px-4 py-3.5 text-fg2">{conversation.recommendation_count}</td>
                    <td className="px-4 py-3.5 text-fg3">{formatDate(conversation.updated_at)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => onOpenConversation(conversation.id)}
                          aria-label={`查看会话 ${conversation.title}`}
                          className="pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        >
                          <Eye className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                          查看
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {total > conversations.length && (
            <p className="mt-3 text-[12px] text-fg3">
              当前显示 {conversations.length} / {total} 次会话，可用搜索缩小范围。
            </p>
          )}
        </>
      )}
    </section>
  );
}
