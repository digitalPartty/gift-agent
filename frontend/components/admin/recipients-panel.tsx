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
import { listAdminRecipients } from "@/lib/api";

const RELATION_LABELS: Record<string, string> = {
  partner: "伴侣",
  friend: "朋友",
  parent: "父母",
  colleague: "同事",
  superior: "上司 / 领导",
  child: "孩子",
  teacher: "老师",
  other: "其他",
};

const OCCASION_LABELS: Record<string, string> = {
  birthday: "生日",
  anniversary: "纪念日",
  festival: "节日",
  graduation: "毕业",
  coming_of_age: "成人礼",
  wedding: "婚礼",
  housewarming: "乔迁",
  visit: "探望",
  thank_you: "答谢",
  condolence: "白事 / 吊唁",
};

function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function formatBudget(min: unknown, max: unknown): string | null {
  const lo = typeof min === "number" ? min : null;
  const hi = typeof max === "number" ? max : null;
  if (lo !== null && hi !== null) return `¥${lo} - ¥${hi}`;
  if (hi !== null) return `¥${hi} 以内`;
  if (lo !== null) return `¥${lo} 起`;
  return null;
}

export function RecipientsPanel({
  token,
  onUnauthorized,
  query,
  onFilterChange,
}: {
  token: string;
  onUnauthorized: () => void;
  query: string;
  onFilterChange: (query: string) => void;
}) {
  const [queryDraft, setQueryDraft] = useState(query);
  const load = useCallback(
    (authToken: string) => listAdminRecipients(authToken, { query, limit: 100 }),
    [query],
  );
  const { data, loading, error, reload } = useAdminPage({
    token,
    key: query,
    load,
    onUnauthorized,
  });
  const recipients = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <section aria-labelledby="recipients-heading">
      <PanelHeader
        titleId="recipients-heading"
        eyebrow="数据"
        title="收礼人档案"
        description={`共 ${total} 份从对话中沉淀的收礼人画像。`}
      />

      <form
        className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center"
        onSubmit={(event) => {
          event.preventDefault();
          onFilterChange(queryDraft.trim());
        }}
      >
        <label htmlFor="recipient-search" className="sr-only">
          搜索收礼人档案
        </label>
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg3"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <input
            id="recipient-search"
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="搜索称呼或关系"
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
        <ErrorBlock message={`收礼人档案加载失败：${error}`} onRetry={reload} />
      ) : loading ? (
        <LoadingBlock label="正在加载收礼人档案…" />
      ) : recipients.length === 0 ? (
        <EmptyBlock
          title="没有匹配的收礼人档案"
          description="调整筛选条件，或在前台开始对话沉淀画像后再回来查看。"
        />
      ) : (
        <>
          <div className="mt-5 grid gap-3.5 md:grid-cols-2">
            {recipients.map((recipient) => {
              const profile = recipient.profile ?? {};
              const relationLabel = recipient.relation
                ? (RELATION_LABELS[recipient.relation] ?? recipient.relation)
                : "关系未知";
              const occasionCode = typeof profile.occasion === "string" ? profile.occasion : null;
              const occasionText =
                typeof profile.occasion_text === "string" ? profile.occasion_text : null;
              const occasionLabel =
                occasionText ||
                (occasionCode ? (OCCASION_LABELS[occasionCode] ?? occasionCode) : null);
              const budgetText = formatBudget(profile.budget_min, profile.budget_max);
              const goal =
                typeof profile.gift_goal === "string" && profile.gift_goal
                  ? profile.gift_goal
                  : null;
              const interests = asStringArray(profile.interests);
              const wishes = asStringArray(profile.wishes);
              const taboos = asStringArray(profile.taboos);
              const alreadyHas = asStringArray(profile.already_has);

              return (
                <article
                  key={recipient.id}
                  className="glass-card flex flex-col justify-between rounded-[20px] p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-[15px] font-semibold text-fg">
                            {recipient.name || "未命名收礼人"}
                          </h3>
                          <span className="glass-pill rounded-full px-2.5 py-0.5 text-[11px] font-medium text-accent">
                            {relationLabel}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-fg2">
                          {occasionLabel && <span>场合：{occasionLabel}</span>}
                          {budgetText && <span>预算：{budgetText}</span>}
                          {goal && <span>目的：{goal}</span>}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] text-fg3">
                        {formatDate(recipient.updated_at)}
                      </span>
                    </div>

                    {(interests.length > 0 ||
                      wishes.length > 0 ||
                      taboos.length > 0 ||
                      alreadyHas.length > 0) && (
                      <div className="mt-3 space-y-2 border-t border-[var(--glass-border)] pt-3 text-[11.5px]">
                        {interests.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-fg3">兴趣：</span>
                            {interests.map((item) => (
                              <span
                                key={item}
                                className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-fg"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        )}
                        {wishes.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-fg3">心愿：</span>
                            {wishes.map((item) => (
                              <span
                                key={item}
                                className="rounded-full bg-[var(--green-soft)] px-2.5 py-0.5 text-green"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        )}
                        {taboos.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-fg3">禁忌：</span>
                            {taboos.map((item) => (
                              <span
                                key={item}
                                className="rounded-full bg-[var(--warn-soft)] px-2.5 py-0.5 text-warn"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        )}
                        {alreadyHas.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-fg3">已有：</span>
                            {alreadyHas.map((item) => (
                              <span
                                key={item}
                                className="glass-pill rounded-full px-2.5 py-0.5 text-fg2"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {total > recipients.length && (
            <p className="mt-3 text-[12px] text-fg3">
              当前显示 {recipients.length} / {total} 份档案，可用搜索缩小范围。
            </p>
          )}
        </>
      )}
    </section>
  );
}
