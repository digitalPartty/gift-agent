"use client";

import { useCallback, useState } from "react";
import { Search } from "lucide-react";
import {
  CONTROL_CLASS,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PanelHeader,
} from "@/components/admin/admin-shared";
import { useAdminPage } from "@/hooks/use-admin-page";
import { formatDate } from "@/lib/admin-format";
import { listAdminRecommendations } from "@/lib/api";

export function RecommendationsPanel({
  token,
  onUnauthorized,
  query,
  onFilterChange,
  onOpenConversation,
}: {
  token: string;
  onUnauthorized: () => void;
  query: string;
  onFilterChange: (query: string) => void;
  onOpenConversation: (id: string) => void;
}) {
  const [queryDraft, setQueryDraft] = useState(query);
  const load = useCallback(
    (authToken: string) => listAdminRecommendations(authToken, { query, limit: 100 }),
    [query],
  );
  const { data, loading, error, reload } = useAdminPage({
    token,
    key: query,
    load,
    onUnauthorized,
  });
  const recommendations = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <section aria-labelledby="recommendations-heading">
      <PanelHeader
        titleId="recommendations-heading"
        eyebrow="数据"
        title="推荐记录"
        description={`共 ${total} 条已落库的推荐卡片（包含联网生成与历史礼物库推荐）。`}
      />

      <form
        className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center"
        onSubmit={(event) => {
          event.preventDefault();
          onFilterChange(queryDraft.trim());
        }}
      >
        <label htmlFor="recommendation-search" className="sr-only">
          搜索推荐记录
        </label>
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg3"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <input
            id="recommendation-search"
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="搜索礼物名称、分类或会话标题"
            className={`${CONTROL_CLASS} pl-10`}
          />
        </div>
        <button
          type="submit"
          className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-5 text-[13px] font-medium text-fg hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          筛选
        </button>
      </form>

      {error ? (
        <ErrorBlock message={`推荐记录加载失败：${error}`} onRetry={reload} />
      ) : loading ? (
        <LoadingBlock label="正在加载推荐记录…" />
      ) : recommendations.length === 0 ? (
        <EmptyBlock
          title="没有匹配的推荐记录"
          description="调整筛选条件，或在前台完成一次推荐生成后再回来查看。"
        />
      ) : (
        <>
          <div className="mt-5 overflow-x-auto rounded-[20px] border border-[var(--glass-border)]">
            <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
              <thead className="bg-[var(--glass-card)] text-[11.5px] font-medium text-fg3">
                <tr>
                  <th className="px-4 py-3">礼物方向 / 名称</th>
                  <th className="px-4 py-3">分类</th>
                  <th className="px-4 py-3">来源</th>
                  <th className="px-4 py-3">所属会话</th>
                  <th className="px-4 py-3">生成时间</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--glass-border)]">
                {recommendations.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[var(--glass-card)]">
                    <td className="px-4 py-3">
                      <p className="font-medium text-fg">{rec.name}</p>
                      <p className="mt-0.5 line-clamp-1 text-[11.5px] text-fg3">{rec.reason}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-fg2">{rec.category}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {rec.gift_id ? (
                        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-accent">
                          礼物库
                        </span>
                      ) : (
                        <span className="rounded-full bg-[var(--green-soft)] px-2.5 py-1 text-[11px] font-medium text-green">
                          联网生成
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenConversation(rec.conversation_id)}
                        className="pressable text-left text-[12.5px] font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        {rec.conversation_title}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-[12px] whitespace-nowrap text-fg3">
                      {formatDate(rec.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {total > recommendations.length && (
            <p className="mt-3 text-[12px] text-fg3">
              当前显示 {recommendations.length} / {total} 条记录，可用搜索缩小范围。
            </p>
          )}
        </>
      )}
    </section>
  );
}
