"use client";

import { useCallback } from "react";
import {
  ArrowUpRight,
  BarChart3,
  Bot,
  Eye,
  MessageCircle,
  MessagesSquare,
  PackageCheck,
  RefreshCw,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useAdminPage } from "@/hooks/use-admin-page";
import { STAGE_LABELS, formatDate } from "@/lib/admin-format";
import { getAdminStats } from "@/lib/api";
import {
  ErrorBlock,
  LoadingBlock,
  PanelHeader,
  type AdminNavigation,
  type GiftStatusFilter,
} from "@/components/admin/admin-shared";
function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  onClick,
  actionLabel,
}: {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  onClick?: () => void;
  actionLabel?: string;
}) {
  const content = (
    <>
      <div className="flex w-full items-center justify-between gap-2">
        <p className="text-[12px] font-medium text-fg3">{label}</p>
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-accent transition-transform duration-150 group-hover:scale-105"
          aria-hidden="true"
        >
          <Icon className="size-4" strokeWidth={1.9} />
        </span>
      </div>
      <p className="mt-2 text-[30px] leading-none font-semibold tracking-[-0.04em] text-fg">
        {value}
      </p>
      <div className="mt-2 flex w-full items-center justify-between gap-2">
        <p className="text-[11.5px] leading-relaxed text-fg3">{hint}</p>
        {onClick && (
          <ArrowUpRight
            className="size-3.5 shrink-0 text-fg3 transition-colors group-hover:text-accent"
            strokeWidth={2}
            aria-hidden="true"
          />
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={actionLabel ?? `查看${label}`}
        className="pressable glass-card group flex w-full flex-col items-start rounded-[22px] px-4 py-4 text-left transition-colors hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {content}
      </button>
    );
  }

  return <article className="glass-card rounded-[22px] px-4 py-4">{content}</article>;
}

export function OverviewPanel({
  token,
  onUnauthorized,
  onNavigate,
  onOpenConversation,
}: {
  token: string;
  onUnauthorized: () => void;
  onNavigate: (view: AdminNavigation) => void;
  onOpenConversation: (id: string) => void;
}) {
  const load = useCallback((authToken: string) => getAdminStats(authToken), []);
  const {
    data: stats,
    loading,
    error,
    reload,
  } = useAdminPage({
    token,
    load,
    onUnauthorized,
  });

  const goGifts = (query = "", status: GiftStatusFilter = "all") =>
    onNavigate({ tab: "gifts", giftQuery: query, giftStatus: status });
  const goConversations = () =>
    onNavigate({
      tab: "conversations",
      conversationQuery: "",
      conversationStage: "all",
    });
  const goRecommendations = (query = "") =>
    onNavigate({ tab: "recommendations", recommendationQuery: query });
  const goRecipients = () => onNavigate({ tab: "recipients", recipientQuery: "" });

  return (
    <section aria-labelledby="overview-heading">
      <PanelHeader
        titleId="overview-heading"
        eyebrow="运营驾驶舱"
        title="今天，礼物库在做什么"
        description="点选任意指标或榜单条目，可直接进入对应的数据页面与筛选视图。"
        action={
          <button
            type="button"
            onClick={reload}
            disabled={loading}
            aria-label="刷新概览"
            className="pressable glass-pill inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          >
            <RefreshCw
              className={loading ? "size-4 animate-spin motion-reduce:animate-none" : "size-4"}
              strokeWidth={2}
              aria-hidden="true"
            />
          </button>
        }
      />
      {error && <ErrorBlock message={`概览加载失败：${error}`} onRetry={reload} />}
      {!stats && loading && <LoadingBlock label="正在加载概览…" />}
      {stats && (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
            <StatCard
              label="上架礼物"
              value={stats.active_gifts}
              hint={`共 ${stats.total_gifts} 件，${Math.max(0, stats.total_gifts - stats.active_gifts)} 件已下架`}
              icon={PackageCheck}
              actionLabel="查看上架礼物"
              onClick={() => goGifts("", "active")}
            />
            <StatCard
              label="会话"
              value={stats.total_conversations}
              hint="累计创建的对话"
              icon={MessagesSquare}
              actionLabel="查看全部会话"
              onClick={goConversations}
            />
            <StatCard
              label="推荐次数"
              value={stats.total_recommendations}
              hint="累计生成的推荐卡片"
              icon={BarChart3}
              actionLabel="查看推荐记录"
              onClick={() => goRecommendations()}
            />
            <StatCard
              label="收礼人档案"
              value={stats.total_recipients}
              hint="从对话中沉淀的画像"
              icon={Users}
              actionLabel="查看收礼人档案"
              onClick={goRecipients}
            />
            <StatCard
              label="消息"
              value={stats.total_messages}
              hint="分布在全部会话中"
              icon={MessageCircle}
              actionLabel="进入会话记录查看消息"
              onClick={goConversations}
            />
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3 sm:gap-4">
            <button
              type="button"
              onClick={() => goGifts("", "all")}
              className="pressable glass-card group flex flex-col justify-between rounded-[20px] p-4 text-left transition-colors hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-fg3">礼物上架率</span>
                <ArrowUpRight
                  className="size-3.5 text-fg3 transition-colors group-hover:text-accent"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>
              <div className="mt-2.5 flex w-full items-baseline justify-between gap-2">
                <span className="text-[22px] leading-none font-semibold tracking-[-0.03em] text-fg">
                  {stats.total_gifts > 0
                    ? `${Math.round((stats.active_gifts / stats.total_gifts) * 100)}%`
                    : "0%"}
                </span>
                <span className="text-[11.5px] text-fg3">
                  {stats.active_gifts} / {stats.total_gifts} 件
                </span>
              </div>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-[var(--accent-soft)]">
                <div
                  className="h-full rounded-full bg-accent-fill transition-all"
                  style={{
                    width: `${
                      stats.total_gifts > 0
                        ? Math.min(100, Math.round((stats.active_gifts / stats.total_gifts) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
            </button>

            <button
              type="button"
              onClick={goConversations}
              className="pressable glass-card group flex flex-col justify-between rounded-[20px] p-4 text-left transition-colors hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-fg3">场均消息数</span>
                <ArrowUpRight
                  className="size-3.5 text-fg3 transition-colors group-hover:text-accent"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2.5 text-[22px] leading-none font-semibold tracking-[-0.03em] text-fg">
                {stats.total_conversations > 0
                  ? (stats.total_messages / stats.total_conversations).toFixed(1)
                  : "0.0"}
              </p>
              <p className="mt-2 text-[11.5px] text-fg3">点击进入会话记录筛选查看</p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ tab: "models" })}
              className="pressable glass-card group flex flex-col justify-between rounded-[20px] p-4 text-left transition-colors hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-fg3">平台模型</span>
                <ArrowUpRight
                  className="size-3.5 text-fg3 transition-colors group-hover:text-accent"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2.5 flex items-center gap-2 text-[18px] leading-none font-semibold tracking-[-0.02em] text-fg">
                <Bot className="size-4 text-accent" strokeWidth={1.9} aria-hidden="true" />
                管理平台可用模型
              </p>
              <p className="mt-2 text-[11.5px] text-fg3">添加、编辑模型提供商，支持同时启用多个</p>
            </button>
          </div>

          <div className="mt-6 grid gap-4 xl:grid-cols-2">
            <section aria-labelledby="top-gifts-heading" className="glass-card rounded-[22px] p-5">
              <div className="flex items-baseline justify-between gap-3">
                <h2
                  id="top-gifts-heading"
                  className="text-[15px] font-semibold tracking-[-0.01em] text-fg"
                >
                  推荐榜
                </h2>
                <button
                  type="button"
                  onClick={() => goGifts("", "all")}
                  className="pressable inline-flex min-h-11 items-center rounded-full px-2 text-[11px] font-medium text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  查看礼物库
                </button>
              </div>
              {stats.top_gifts.length === 0 ? (
                <p className="mt-4 text-[13px] leading-relaxed text-fg3">
                  还没有推荐数据。完成一次对话后，这里会出现使用情况。
                </p>
              ) : (
                <ol className="mt-3 space-y-1.5">
                  {stats.top_gifts.map((item, index) => (
                    <li key={`${item.gift_id ?? "web"}-${item.name}-${index}`}>
                      <button
                        type="button"
                        onClick={() => {
                          if (item.gift_id) {
                            goGifts(item.name, "all");
                          } else {
                            goRecommendations(item.name);
                          }
                        }}
                        className="pressable group block w-full rounded-[14px] px-2.5 py-2 text-left transition-colors hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[11px] font-semibold text-accent">
                            {index + 1}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-fg">
                            {item.name}
                          </span>
                          <span className="text-[12px] font-semibold text-fg2">
                            {item.count} 次
                          </span>
                          <ArrowUpRight
                            className="size-3.5 shrink-0 text-fg3 transition-colors group-hover:text-accent"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        </div>
                        <div className="mt-2 ml-10 h-1.5 rounded-full bg-[var(--accent-soft)]">
                          <div
                            className="h-full rounded-full bg-accent-fill"
                            style={{
                              width: `${Math.max(
                                12,
                                Math.round(
                                  (item.count / Math.max(1, stats.top_gifts[0]?.count ?? 1)) * 100,
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section
              aria-labelledby="recent-conversations-heading"
              className="glass-card rounded-[22px] p-5"
            >
              <div className="flex items-baseline justify-between gap-3">
                <h2
                  id="recent-conversations-heading"
                  className="text-[15px] font-semibold tracking-[-0.01em] text-fg"
                >
                  最近会话
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate({ tab: "conversations" })}
                  className="pressable inline-flex min-h-11 items-center rounded-full px-2 text-[11px] font-medium text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  查看全部
                </button>
              </div>
              {stats.recent_conversations.length === 0 ? (
                <p className="mt-4 text-[13px] leading-relaxed text-fg3">
                  还没有会话。用户在前台开始对话后，这里会出现记录。
                </p>
              ) : (
                <ul className="mt-3 space-y-1">
                  {stats.recent_conversations.map((conversation) => (
                    <li key={conversation.id}>
                      <button
                        type="button"
                        onClick={() => onOpenConversation(conversation.id)}
                        className="pressable flex min-h-11 w-full items-center justify-between gap-3 rounded-[14px] px-2.5 text-left hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium text-fg">
                            {conversation.title}
                          </span>
                          <span className="mt-0.5 block text-[11px] text-fg3">
                            {STAGE_LABELS[conversation.stage]} · {conversation.message_count} 条消息
                            · {formatDate(conversation.updated_at)}
                          </span>
                        </span>
                        <Eye
                          className="size-4 shrink-0 text-fg3"
                          strokeWidth={1.9}
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
