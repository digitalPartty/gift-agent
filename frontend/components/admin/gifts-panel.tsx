"use client";

import { useCallback, useState } from "react";
import { Eye, EyeOff, LoaderCircle, Pencil, Plus, Search } from "lucide-react";
import { GiftDialog } from "@/components/admin/gift-dialog";
import {
  CONTROL_CLASS,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PanelHeader,
  isUnauthorized,
  type GiftStatusFilter,
} from "@/components/admin/admin-shared";
import { useAdminPage } from "@/hooks/use-admin-page";
import { createAdminGift, describeError, listAdminGifts, updateAdminGift } from "@/lib/api";
import type { Gift, GiftInput } from "@/types/api";

export function GiftsPanel({
  token,
  onUnauthorized,
  query,
  status,
  onFilterChange,
}: {
  token: string;
  onUnauthorized: () => void;
  query: string;
  status: GiftStatusFilter;
  onFilterChange: (query: string, status: GiftStatusFilter) => void;
}) {
  const [queryDraft, setQueryDraft] = useState(query);
  const [statusDraft, setStatusDraft] = useState(status);
  const [actionError, setActionError] = useState<string | null>(null);
  const [togglingGiftId, setTogglingGiftId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingGift, setEditingGift] = useState<Gift | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(
    (authToken: string) =>
      listAdminGifts(authToken, {
        query,
        isActive: status === "all" ? null : status === "active",
        limit: 100,
      }),
    [query, status],
  );
  const { data, loading, error, reload } = useAdminPage({
    token,
    key: `${query}:${status}`,
    load,
    onUnauthorized,
  });
  const gifts = data?.items ?? [];
  const total = data?.total ?? 0;

  const refresh = () => {
    setActionError(null);
    reload();
  };

  const openCreateGift = () => {
    setEditingGift(null);
    setSaveError(null);
    setDialogOpen(true);
  };

  const openEditGift = (gift: Gift) => {
    setEditingGift(gift);
    setSaveError(null);
    setDialogOpen(true);
  };

  const saveGift = async (input: GiftInput) => {
    setSaving(true);
    setSaveError(null);
    try {
      if (editingGift) {
        await updateAdminGift(token, editingGift.id, input);
      } else {
        await createAdminGift(token, input);
      }
      setDialogOpen(false);
      setEditingGift(null);
      reload();
    } catch (saveFailure) {
      if (isUnauthorized(saveFailure)) {
        onUnauthorized();
        return;
      }
      setSaveError(describeError(saveFailure));
    } finally {
      setSaving(false);
    }
  };

  const toggleGiftActive = async (gift: Gift) => {
    if (togglingGiftId) return;
    setTogglingGiftId(gift.id);
    setActionError(null);
    try {
      await updateAdminGift(token, gift.id, { is_active: !gift.is_active });
      reload();
    } catch (toggleFailure) {
      if (isUnauthorized(toggleFailure)) {
        onUnauthorized();
        return;
      }
      setActionError(describeError(toggleFailure));
    } finally {
      setTogglingGiftId(null);
    }
  };

  return (
    <section aria-labelledby="gifts-heading">
      <PanelHeader
        titleId="gifts-heading"
        eyebrow="目录"
        title="礼物库"
        description={`共 ${total} 件，上架后会参与推荐。修改推荐理由提示与避雷提示时，请确认内容仍然 grounded 在礼物事实上。`}
        action={
          <button
            type="button"
            onClick={openCreateGift}
            className="pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent-fill px-4 text-[13px] font-semibold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <Plus className="size-4" strokeWidth={2.2} aria-hidden="true" />
            新增礼物
          </button>
        }
      />

      <form
        className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center"
        onSubmit={(event) => {
          event.preventDefault();
          setActionError(null);
          onFilterChange(queryDraft.trim(), statusDraft);
        }}
      >
        <label htmlFor="gift-search" className="sr-only">
          搜索礼物
        </label>
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg3"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <input
            id="gift-search"
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="搜索名称、分类或简介"
            className={`${CONTROL_CLASS} pl-10`}
          />
        </div>
        <label htmlFor="gift-status-filter" className="sr-only">
          上架状态
        </label>
        <select
          id="gift-status-filter"
          value={statusDraft}
          onChange={(event) => setStatusDraft(event.target.value as GiftStatusFilter)}
          className={`${CONTROL_CLASS} sm:w-36`}
        >
          <option value="all">全部状态</option>
          <option value="active">已上架</option>
          <option value="inactive">已下架</option>
        </select>
        <button
          type="submit"
          className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-5 text-[13px] font-medium text-fg hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          筛选
        </button>
      </form>

      {actionError && <ErrorBlock message={`操作失败：${actionError}`} onRetry={refresh} />}
      {error ? (
        <ErrorBlock message={`礼物库加载失败：${error}`} onRetry={refresh} />
      ) : loading ? (
        <LoadingBlock label="正在加载礼物库…" />
      ) : gifts.length === 0 ? (
        <EmptyBlock
          title="没有匹配的礼物"
          description="调整筛选条件，或新增一件礼物。新增后上架即可参与推荐。"
        />
      ) : (
        <>
          <div className="mt-5 overflow-x-auto rounded-[20px] border border-[var(--glass-border)]">
            <table className="w-full min-w-[840px] border-collapse text-left text-[13px]">
              <thead className="bg-[var(--accent-soft)] text-[11px] font-semibold text-fg2">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    礼物
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    分类
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    价格
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    状态
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {gifts.map((gift) => (
                  <tr key={gift.id} className="border-t border-[var(--glass-border)] align-top">
                    <td className="max-w-[330px] px-4 py-3.5">
                      <p className="truncate font-medium text-fg">{gift.name}</p>
                      <p className="mt-1 truncate text-[11.5px] text-fg3">
                        {gift.tags
                          .slice(0, 3)
                          .map((tag) => `#${tag}`)
                          .join(" ") || "暂无标签"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-fg2">{gift.category}</td>
                    <td className="px-4 py-3.5 font-semibold text-fg">¥{gift.price}</td>
                    <td className="px-4 py-3.5">
                      <span
                        className={
                          gift.is_active
                            ? "inline-flex items-center gap-1.5 rounded-full bg-[var(--green-soft)] px-2.5 py-1 text-[11px] font-semibold text-green"
                            : "inline-flex items-center gap-1.5 rounded-full bg-[var(--warn-soft)] px-2.5 py-1 text-[11px] font-semibold text-warn"
                        }
                      >
                        <span
                          className={
                            gift.is_active
                              ? "size-1.5 rounded-full bg-green"
                              : "size-1.5 rounded-full bg-warn"
                          }
                          aria-hidden="true"
                        />
                        {gift.is_active ? "已上架" : "已下架"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditGift(gift)}
                          aria-label={`编辑 ${gift.name}`}
                          className="pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        >
                          <Pencil className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                          编辑
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleGiftActive(gift)}
                          disabled={togglingGiftId === gift.id}
                          aria-label={gift.is_active ? `下架 ${gift.name}` : `上架 ${gift.name}`}
                          className="pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                        >
                          {togglingGiftId === gift.id ? (
                            <LoaderCircle
                              className="size-3.5 animate-spin motion-reduce:animate-none"
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          ) : gift.is_active ? (
                            <EyeOff className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                          ) : (
                            <Eye className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                          )}
                          {gift.is_active ? "下架" : "上架"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {total > gifts.length && (
            <p className="mt-3 text-[12px] text-fg3">
              当前显示 {gifts.length} / {total} 件，可用搜索缩小范围。
            </p>
          )}
        </>
      )}

      {dialogOpen && (
        <GiftDialog
          key={editingGift?.id ?? "new-gift"}
          gift={editingGift}
          saving={saving}
          error={saveError}
          onClose={() => {
            if (!saving) setDialogOpen(false);
          }}
          onSave={(input) => void saveGift(input)}
        />
      )}
    </section>
  );
}
