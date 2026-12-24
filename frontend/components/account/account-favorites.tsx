"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ExternalLink,
  Gift as GiftIcon,
  Heart,
  LoaderCircle,
  Search,
  Sparkles,
} from "lucide-react";
import {
  FormMessage,
  inputClass,
  linkClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/auth/form-field";
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  SectionHeading,
  asNumber,
  asStringArray,
  asText,
  formatDateTime,
  formatPrice,
} from "@/components/account/account-ui";
import { createFavorite, deleteFavorite, describeError, listFavorites, listGifts } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { FavoriteOut, Gift } from "@/types/api";

type FavoriteView = "recommendation" | "gift";
type Feedback = { tone: "success" | "error"; text: string } | null;

export function AccountFavorites() {
  const [view, setView] = useState<FavoriteView>("recommendation");
  const [recommendations, setRecommendations] = useState<FavoriteOut[]>([]);
  const [giftFavorites, setGiftFavorites] = useState<FavoriteOut[]>([]);
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [giftTotal, setGiftTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [giftsLoading, setGiftsLoading] = useState(false);
  const [giftError, setGiftError] = useState("");
  const [giftQuery, setGiftQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const favoriteByGiftId = useMemo(
    () => new Map(giftFavorites.map((favorite) => [favorite.target_id, favorite])),
    [giftFavorites],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [recommendationPage, giftFavoritePage, giftPage] = await Promise.all([
          listFavorites({ limit: 100, target_type: "recommendation" }),
          listFavorites({ limit: 100, target_type: "gift" }),
          listGifts(100, 0),
        ]);
        if (!active) return;
        setRecommendations(recommendationPage.items);
        setGiftFavorites(giftFavoritePage.items);
        setGifts(giftPage.items);
        setGiftTotal(giftPage.total);
        setAppliedQuery("");
        setGiftError("");
      } catch (caught) {
        if (active) setError(describeError(caught));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const loadGifts = useCallback(async (q: string) => {
    setGiftsLoading(true);
    setGiftError("");
    try {
      const page = await listGifts(100, 0, q || undefined);
      setGifts(page.items);
      setGiftTotal(page.total);
      setAppliedQuery(q);
    } catch (caught) {
      setGiftError(describeError(caught));
    } finally {
      setGiftsLoading(false);
    }
  }, []);

  const switchView = (next: FavoriteView) => {
    if (next === view) return;
    setView(next);
    setFeedback(null);
  };

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    void loadGifts(giftQuery.trim());
  };

  const clearSearch = () => {
    setGiftQuery("");
    setFeedback(null);
    void loadGifts("");
  };

  const removeFavorite = async (favorite: FavoriteOut) => {
    if (busyKey) return;
    setBusyKey(`fav-${favorite.id}`);
    setFeedback(null);
    try {
      await deleteFavorite(favorite.id);
      if (favorite.target_type === "recommendation") {
        setRecommendations((current) => current.filter((item) => item.id !== favorite.id));
      } else {
        setGiftFavorites((current) => current.filter((item) => item.id !== favorite.id));
      }
      setFeedback({ tone: "success", text: "已取消收藏。" });
    } catch (caught) {
      setFeedback({ tone: "error", text: describeError(caught) });
    } finally {
      setBusyKey(null);
    }
  };

  const toggleGiftFavorite = async (gift: Gift) => {
    if (busyKey) return;
    const existing = favoriteByGiftId.get(gift.id);
    setBusyKey(`gift-${gift.id}`);
    setFeedback(null);
    try {
      if (existing) {
        await deleteFavorite(existing.id);
        setGiftFavorites((current) => current.filter((item) => item.id !== existing.id));
        setFeedback({ tone: "success", text: "已取消收藏。" });
      } else {
        const created = await createFavorite({ target_type: "gift", target_id: gift.id });
        setGiftFavorites((current) =>
          current.some((item) => item.id === created.id) ? current : [created, ...current],
        );
        setFeedback({ tone: "success", text: "已加入收藏。" });
      }
    } catch (caught) {
      setFeedback({ tone: "error", text: describeError(caught) });
    } finally {
      setBusyKey(null);
    }
  };

  if (loading) return <LoadingBlock label="正在加载收藏夹…" />;

  return (
    <div>
      <SectionHeading
        title="收藏夹"
        description="收藏会保存当时的快照，对话删除后仍然保留。可以在推荐方向与礼物库之间切换。"
      />

      {error ? (
        <div className="mt-5">
          <ErrorBlock
            message={error}
            onRetry={() => {
              setLoading(true);
              setError("");
              setReloadKey((key) => key + 1);
            }}
          />
        </div>
      ) : (
        <>
          <div
            className="glass-pill mt-4 inline-flex flex-wrap rounded-full p-1"
            role="tablist"
            aria-label="收藏夹视图"
          >
            <button
              type="button"
              role="tab"
              id="favorites-tab-recommendation"
              aria-selected={view === "recommendation"}
              aria-controls="favorites-panel"
              onClick={() => switchView("recommendation")}
              className={cn(
                "pressable inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                view === "recommendation"
                  ? "bg-[var(--segment-active)] text-fg shadow-sm"
                  : "text-fg2 hover:text-fg",
              )}
            >
              <Sparkles className="size-4" strokeWidth={1.9} aria-hidden="true" />
              推荐方向
              <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-accent">
                {recommendations.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              id="favorites-tab-gift"
              aria-selected={view === "gift"}
              aria-controls="favorites-panel"
              onClick={() => switchView("gift")}
              className={cn(
                "pressable inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                view === "gift"
                  ? "bg-[var(--segment-active)] text-fg shadow-sm"
                  : "text-fg2 hover:text-fg",
              )}
            >
              <GiftIcon className="size-4" strokeWidth={1.9} aria-hidden="true" />
              礼物库
              {giftFavorites.length > 0 && (
                <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-accent">
                  {giftFavorites.length}
                </span>
              )}
            </button>
          </div>

          <div className="mt-3 space-y-2" aria-live="polite">
            {feedback && (
              <FormMessage
                tone={feedback.tone}
                className={cn(
                  "rounded-[16px] px-3.5 py-2.5",
                  feedback.tone === "error" && "bg-[var(--warn-soft)]",
                  feedback.tone === "success" && "bg-[var(--green-soft)]",
                )}
              >
                {feedback.text}
              </FormMessage>
            )}
          </div>

          <div
            id="favorites-panel"
            role="tabpanel"
            aria-labelledby={
              view === "recommendation" ? "favorites-tab-recommendation" : "favorites-tab-gift"
            }
            className="mt-4"
          >
            {view === "recommendation" ? (
              recommendations.length === 0 ? (
                <EmptyBlock
                  icon={Heart}
                  title="还没有收藏的推荐方向"
                  description="在对话生成的提案里点一下心形，就能把方向和理由留在这里。"
                  action={
                    <Link href="/" className={primaryButtonClass}>
                      去开始对话
                      <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
                    </Link>
                  }
                />
              ) : (
                <ul className="grid gap-3 xl:grid-cols-2">
                  {recommendations.map((favorite) => (
                    <FavoriteSnapshotCard
                      key={favorite.id}
                      favorite={favorite}
                      busy={busyKey === `fav-${favorite.id}`}
                      disabled={busyKey !== null}
                      onRemove={() => void removeFavorite(favorite)}
                    />
                  ))}
                </ul>
              )
            ) : (
              <div className="space-y-6">
                <section aria-labelledby="gift-favorites-heading">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3
                      id="gift-favorites-heading"
                      className="text-[15px] font-semibold tracking-[-0.01em] text-fg"
                    >
                      已收藏的礼物
                    </h3>
                    <span className="text-[11.5px] text-fg3">{giftFavorites.length} 件</span>
                  </div>
                  {giftFavorites.length === 0 ? (
                    <div className="mt-3">
                      <EmptyBlock
                        compact
                        icon={Heart}
                        title="还没有收藏礼物"
                        description="在下方礼物库点一下心形，就能把喜欢的礼物留在这里。"
                      />
                    </div>
                  ) : (
                    <ul className="mt-3 grid gap-3 xl:grid-cols-2">
                      {giftFavorites.map((favorite) => (
                        <FavoriteSnapshotCard
                          key={favorite.id}
                          favorite={favorite}
                          busy={busyKey === `fav-${favorite.id}`}
                          disabled={busyKey !== null}
                          onRemove={() => void removeFavorite(favorite)}
                        />
                      ))}
                    </ul>
                  )}
                </section>

                <section
                  className="border-t border-[var(--ring-track)] pt-5"
                  aria-labelledby="gift-library-heading"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h3
                        id="gift-library-heading"
                        className="text-[15px] font-semibold tracking-[-0.01em] text-fg"
                      >
                        浏览礼物库
                      </h3>
                      <p className="mt-1 text-[12px] text-fg3">
                        {appliedQuery
                          ? `搜索「${appliedQuery}」找到 ${giftTotal} 件礼物。`
                          : `共 ${giftTotal} 件礼物。`}
                      </p>
                    </div>
                    <form
                      className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row"
                      role="search"
                      onSubmit={handleSearch}
                    >
                      <label htmlFor="gift-search" className="sr-only">
                        搜索礼物库
                      </label>
                      <input
                        id="gift-search"
                        type="search"
                        value={giftQuery}
                        onChange={(event) => setGiftQuery(event.target.value)}
                        placeholder="搜索名称、分类或标签"
                        className={inputClass + " sm:w-64"}
                        disabled={giftsLoading}
                      />
                      <button
                        type="submit"
                        disabled={giftsLoading}
                        className={secondaryButtonClass + " shrink-0"}
                      >
                        {giftsLoading ? (
                          <LoaderCircle
                            className="size-4 animate-spin motion-reduce:animate-none"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        ) : (
                          <Search className="size-4" strokeWidth={1.9} aria-hidden="true" />
                        )}
                        {giftsLoading ? "搜索中…" : "搜索"}
                      </button>
                    </form>
                  </div>

                  <div className="mt-4" aria-busy={giftsLoading}>
                    {giftsLoading ? (
                      <LoadingBlock label="正在搜索礼物库…" />
                    ) : giftError ? (
                      <ErrorBlock
                        message={giftError}
                        onRetry={() => void loadGifts(appliedQuery)}
                      />
                    ) : gifts.length === 0 ? (
                      <EmptyBlock
                        icon={GiftIcon}
                        title={appliedQuery ? "没有找到匹配的礼物" : "礼物库还是空的"}
                        description={
                          appliedQuery
                            ? "换个关键词试试，或清除搜索查看全部礼物。"
                            : "管理员上架礼物后，会出现在这里。"
                        }
                        action={
                          appliedQuery ? (
                            <button
                              type="button"
                              onClick={clearSearch}
                              className={secondaryButtonClass}
                            >
                              清除搜索
                            </button>
                          ) : undefined
                        }
                      />
                    ) : (
                      <>
                        <ul className="grid gap-3 xl:grid-cols-2">
                          {gifts.map((gift) => {
                            const favorite = favoriteByGiftId.get(gift.id);
                            const isFavorite = Boolean(favorite);
                            const busy = busyKey === `gift-${gift.id}`;
                            return (
                              <li key={gift.id}>
                                <article className="glass-card flex h-full flex-col rounded-[22px] p-4 sm:p-5">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <p className="text-[11px] font-medium text-fg3">
                                        {gift.category || "未分类"}
                                      </p>
                                      <h4 className="mt-1 text-[17px] leading-snug font-semibold tracking-[-0.01em] break-words text-fg">
                                        {gift.name}
                                      </h4>
                                      <p className="mt-1.5 text-[13.5px] font-semibold text-fg">
                                        {formatPrice(gift.price, gift.currency)}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => void toggleGiftFavorite(gift)}
                                      disabled={busyKey !== null}
                                      aria-pressed={isFavorite}
                                      aria-label={
                                        isFavorite ? `取消收藏 ${gift.name}` : `收藏 ${gift.name}`
                                      }
                                      className={cn(
                                        "pressable glass-pill inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45",
                                        isFavorite
                                          ? "text-caution hover:border-[var(--caution)]"
                                          : "text-fg2 hover:text-fg",
                                      )}
                                    >
                                      {busy ? (
                                        <LoaderCircle
                                          className="size-4 animate-spin motion-reduce:animate-none"
                                          strokeWidth={2}
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <Heart
                                          className={cn("size-4", isFavorite && "fill-current")}
                                          strokeWidth={1.9}
                                          aria-hidden="true"
                                        />
                                      )}
                                      {busy ? "处理中…" : isFavorite ? "取消收藏" : "收藏"}
                                    </button>
                                  </div>
                                  {gift.description && (
                                    <p className="mt-3 text-[13px] leading-relaxed text-fg2">
                                      {gift.description}
                                    </p>
                                  )}
                                  {gift.tags.length > 0 && (
                                    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="标签">
                                      {gift.tags.map((tag) => (
                                        <li
                                          key={tag}
                                          className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-accent"
                                        >
                                          #{tag}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                  {gift.buy_url && (
                                    <p className="mt-3 text-[12px]">
                                      <a
                                        href={gift.buy_url}
                                        target="_blank"
                                        rel="noreferrer noopener"
                                        className={linkClass}
                                      >
                                        查看购买信息
                                      </a>
                                    </p>
                                  )}
                                </article>
                              </li>
                            );
                          })}
                        </ul>
                        {giftTotal > gifts.length && (
                          <p className="mt-4 text-center text-[12px] text-fg3">
                            仅显示前 {gifts.length} 件，共 {giftTotal} 件。
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function FavoriteSnapshotCard({
  favorite,
  busy,
  disabled,
  onRemove,
}: {
  favorite: FavoriteOut;
  busy: boolean;
  disabled: boolean;
  onRemove: () => void;
}) {
  const snapshot = favorite.snapshot ?? {};
  const isGift = favorite.target_type === "gift";
  const name = asText(snapshot.name) || "未命名礼物";
  const category = asText(snapshot.category);
  const reasonOrDescription = asText(isGift ? snapshot.description : snapshot.reason);
  const caution = isGift ? "" : asText(snapshot.caution);
  const tags = asStringArray(snapshot.tags);
  const matchScore = isGift ? null : asNumber(snapshot.match_score);
  const source = snapshot.source && typeof snapshot.source === "object" ? snapshot.source : null;
  const sourceUrl = asText(source?.url);
  const sourceTitle = asText(source?.title) || sourceUrl;
  const buyUrl = isGift ? asText(snapshot.buy_url) : "";

  return (
    <li>
      <article className="glass-card flex h-full flex-col rounded-[22px] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-fg3">
              {category || (isGift ? "礼物库" : "推荐方向")}
            </p>
            <h4 className="mt-1 text-[17px] leading-snug font-semibold tracking-[-0.01em] break-words text-fg">
              {name}
            </h4>
            <p className="mt-1.5 text-[13.5px] font-semibold text-fg">
              {formatPrice(snapshot.price, snapshot.currency)}
            </p>
            {matchScore !== null && (
              <p className="mt-1 text-[11.5px] font-medium text-fg3">
                匹配度 {matchScore.toFixed(1)} / 5
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onRemove}
            disabled={disabled}
            aria-label={`取消收藏 ${name}`}
            className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium text-caution hover:border-[var(--caution)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-45"
          >
            {busy ? (
              <LoaderCircle
                className="size-4 animate-spin motion-reduce:animate-none"
                strokeWidth={2}
                aria-hidden="true"
              />
            ) : (
              <Heart className="size-4 fill-current" strokeWidth={1.9} aria-hidden="true" />
            )}
            {busy ? "处理中…" : "取消收藏"}
          </button>
        </div>

        {reasonOrDescription && (
          <p className="mt-3 text-[13px] leading-relaxed text-fg">{reasonOrDescription}</p>
        )}
        {caution && (
          <p className="mt-2 text-[12.5px] leading-relaxed text-fg2">
            <span className="font-semibold text-caution">避雷：</span>
            {caution}
          </p>
        )}
        {tags.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="标签">
            {tags.map((tag) => (
              <li
                key={tag}
                className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-accent"
              >
                #{tag}
              </li>
            ))}
          </ul>
        )}
        {sourceUrl && (
          <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-relaxed text-fg3">
            <ExternalLink
              className="mt-0.5 size-3.5 shrink-0"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <span className="shrink-0">来源</span>
            <a
              href={sourceUrl}
              target="_blank"
              rel="noreferrer noopener"
              className={linkClass + " min-w-0 truncate"}
            >
              {sourceTitle}
            </a>
          </p>
        )}
        {buyUrl && (
          <p className="mt-3 text-[12px]">
            <a href={buyUrl} target="_blank" rel="noreferrer noopener" className={linkClass}>
              查看购买信息
            </a>
          </p>
        )}
        <p className="mt-auto pt-3 text-[11px] text-fg3">
          收藏于 {formatDateTime(favorite.created_at)}
        </p>
      </article>
    </li>
  );
}
