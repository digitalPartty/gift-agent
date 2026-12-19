"use client";

import { useState } from "react";
import { LoaderCircle, X } from "lucide-react";
import { AdminDialog } from "@/components/admin/admin-dialog";
import type { Gift, GiftInput } from "@/types/api";

const RELATION_OPTIONS = [
  { value: "partner", label: "伴侣" },
  { value: "friend", label: "朋友" },
  { value: "parent", label: "父母" },
  { value: "colleague", label: "同事" },
  { value: "child", label: "孩子" },
  { value: "teacher", label: "老师" },
  { value: "other", label: "其他" },
];

const OCCASION_OPTIONS = [
  { value: "birthday", label: "生日" },
  { value: "anniversary", label: "纪念日" },
  { value: "festival", label: "节日" },
  { value: "graduation", label: "毕业" },
  { value: "coming_of_age", label: "成人礼" },
  { value: "wedding", label: "婚礼" },
  { value: "housewarming", label: "乔迁" },
  { value: "visit", label: "探望" },
  { value: "thank_you", label: "答谢" },
  { value: "condolence", label: "白事" },
];

const INPUT_CLASS =
  "min-h-11 w-full rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-strong)] px-3.5 text-[14px] text-fg outline-none placeholder:text-fg3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

interface GiftDialogProps {
  gift: Gift | null;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (input: GiftInput) => void;
}

function parseList(value: string): string[] {
  return [
    ...new Set(
      value
        .split(/[,，\n]/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}

export function GiftDialog({ gift, saving, error, onClose, onSave }: GiftDialogProps) {
  const [name, setName] = useState(gift?.name ?? "");
  const [category, setCategory] = useState(gift?.category ?? "");
  const [price, setPrice] = useState(gift ? String(gift.price) : "");
  const [description, setDescription] = useState(gift?.description ?? "");
  const [tags, setTags] = useState(gift?.tags.join("，") ?? "");
  const [relations, setRelations] = useState<string[]>(
    gift?.suitable_relations ?? ["partner", "friend", "parent", "colleague", "other"],
  );
  const [occasions, setOccasions] = useState<string[]>(
    gift?.occasions ?? ["birthday", "festival", "thank_you"],
  );
  const [style, setStyle] = useState(gift?.style.join("，") ?? "practical");
  const [keywords, setKeywords] = useState(gift?.keywords.join("，") ?? "");
  const [reasonHint, setReasonHint] = useState(gift?.reason_hint ?? "");
  const [riskNotes, setRiskNotes] = useState(gift?.risk_notes ?? "");
  const [buyUrl, setBuyUrl] = useState(gift?.buy_url ?? "");
  const [imageUrl, setImageUrl] = useState(gift?.image_url ?? "");
  const [isActive, setIsActive] = useState(gift?.is_active ?? true);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = () => {
    const trimmedName = name.trim();
    const trimmedCategory = category.trim();
    const numericPrice = Number(price);
    if (!trimmedName || !trimmedCategory) {
      setFormError("请填写礼物名称和分类。");
      return;
    }
    if (!Number.isInteger(numericPrice) || numericPrice < 0) {
      setFormError("价格需要是大于等于 0 的整数。");
      return;
    }
    setFormError(null);
    onSave({
      name: trimmedName,
      category: trimmedCategory,
      price: numericPrice,
      currency: "CNY",
      description: description.trim(),
      tags: parseList(tags),
      suitable_relations: relations,
      occasions,
      style: parseList(style),
      keywords: parseList(keywords),
      reason_hint: reasonHint.trim(),
      risk_notes: riskNotes.trim(),
      buy_url: buyUrl.trim() || null,
      image_url: imageUrl.trim() || null,
      is_active: isActive,
    });
  };

  return (
    <AdminDialog onClose={onClose} closeDisabled={saving} labelledBy="gift-dialog-title">
      <form
        className="flex flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <header className="flex items-start justify-between gap-4 border-b border-[var(--glass-border)] px-5 py-5 sm:px-7">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-accent">礼物库</p>
            <h2
              id="gift-dialog-title"
              className="mt-1 text-[24px] font-semibold tracking-[-0.03em]"
            >
              {gift ? "编辑礼物" : "新增礼物"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="关闭礼物编辑"
            className="pressable glass-pill inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          >
            <X className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-5 px-5 py-5 sm:px-7">
          {(formError || error) && (
            <p
              role="alert"
              className="rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-3 text-[13px] leading-relaxed text-warn"
            >
              {formError || error}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
            <div>
              <label htmlFor="gift-name" className="mb-1.5 block text-[12px] font-medium text-fg2">
                礼物名称
              </label>
              <input
                id="gift-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={200}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="gift-category"
                className="mb-1.5 block text-[12px] font-medium text-fg2"
              >
                分类
              </label>
              <input
                id="gift-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                required
                maxLength={80}
                placeholder="例如：摄影配件"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
            <div>
              <label htmlFor="gift-price" className="mb-1.5 block text-[12px] font-medium text-fg2">
                价格（元）
              </label>
              <input
                id="gift-price"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                required
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="gift-tags" className="mb-1.5 block text-[12px] font-medium text-fg2">
                标签
              </label>
              <input
                id="gift-tags"
                value={tags}
                onChange={(event) => setTags(event.target.value)}
                placeholder="用逗号分隔，例如：摄影，实用，预算内"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="gift-description"
              className="mb-1.5 block text-[12px] font-medium text-fg2"
            >
              简介
            </label>
            <textarea
              id="gift-description"
              rows={2}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="min-h-20 w-full resize-y rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-strong)] px-3.5 py-2.5 text-[14px] leading-relaxed text-fg outline-none placeholder:text-fg3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
          </div>

          <fieldset>
            <legend className="mb-2 text-[12px] font-medium text-fg2">适合的关系</legend>
            <div className="flex flex-wrap gap-2">
              {RELATION_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="glass-pill flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[13px] text-fg2 has-[:checked]:border-[var(--accent)] has-[:checked]:text-accent"
                >
                  <input
                    type="checkbox"
                    checked={relations.includes(option.value)}
                    onChange={() =>
                      setRelations((items) =>
                        items.includes(option.value)
                          ? items.filter((item) => item !== option.value)
                          : [...items, option.value],
                      )
                    }
                    className="size-4 accent-[var(--accent-fill)]"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-[12px] font-medium text-fg2">适合的场合</legend>
            <div className="flex flex-wrap gap-2">
              {OCCASION_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="glass-pill flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[13px] text-fg2 has-[:checked]:border-[var(--accent)] has-[:checked]:text-accent"
                >
                  <input
                    type="checkbox"
                    checked={occasions.includes(option.value)}
                    onChange={() =>
                      setOccasions((items) =>
                        items.includes(option.value)
                          ? items.filter((item) => item !== option.value)
                          : [...items, option.value],
                      )
                    }
                    className="size-4 accent-[var(--accent-fill)]"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="gift-reason" className="mb-1.5 block text-[12px] font-medium text-fg2">
              推荐理由提示
            </label>
            <textarea
              id="gift-reason"
              rows={3}
              value={reasonHint}
              onChange={(event) => setReasonHint(event.target.value)}
              placeholder="会拼在用户原话后面，作为推荐理由的礼物事实。"
              className="min-h-24 w-full resize-y rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-strong)] px-3.5 py-2.5 text-[14px] leading-relaxed text-fg outline-none placeholder:text-fg3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
          </div>

          <div>
            <label htmlFor="gift-risk" className="mb-1.5 block text-[12px] font-medium text-fg2">
              避雷提示
            </label>
            <textarea
              id="gift-risk"
              rows={2}
              value={riskNotes}
              onChange={(event) => setRiskNotes(event.target.value)}
              className="min-h-20 w-full resize-y rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-strong)] px-3.5 py-2.5 text-[14px] leading-relaxed text-fg outline-none placeholder:text-fg3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            />
          </div>

          <details className="glass-card rounded-[18px] px-4 py-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-[13px] font-medium text-fg2">
              匹配关键词与链接
            </summary>
            <div className="space-y-4 pt-2">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="gift-style"
                    className="mb-1.5 block text-[12px] font-medium text-fg2"
                  >
                    风格
                  </label>
                  <input
                    id="gift-style"
                    value={style}
                    onChange={(event) => setStyle(event.target.value)}
                    placeholder="practical, experience, keepsake"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="gift-keywords"
                    className="mb-1.5 block text-[12px] font-medium text-fg2"
                  >
                    匹配关键词
                  </label>
                  <input
                    id="gift-keywords"
                    value={keywords}
                    onChange={(event) => setKeywords(event.target.value)}
                    placeholder="用逗号分隔"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="gift-buy-url"
                    className="mb-1.5 block text-[12px] font-medium text-fg2"
                  >
                    购买链接
                  </label>
                  <input
                    id="gift-buy-url"
                    type="url"
                    value={buyUrl}
                    onChange={(event) => setBuyUrl(event.target.value)}
                    placeholder="https://…"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label
                    htmlFor="gift-image-url"
                    className="mb-1.5 block text-[12px] font-medium text-fg2"
                  >
                    图片链接
                  </label>
                  <input
                    id="gift-image-url"
                    type="url"
                    value={imageUrl}
                    onChange={(event) => setImageUrl(event.target.value)}
                    placeholder="https://…"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            </div>
          </details>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] text-fg2">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              className="size-4 accent-[var(--accent-fill)]"
            />
            保存后立即上架，参与推荐
          </label>
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-[var(--glass-border)] px-5 py-4 sm:flex-row sm:justify-end sm:px-7">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="pressable glass-pill inline-flex min-h-11 items-center justify-center rounded-full px-5 text-[13px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={saving}
            className="pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-accent-fill px-6 text-[13px] font-semibold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving && (
              <LoaderCircle
                className="size-4 animate-spin motion-reduce:animate-none"
                strokeWidth={2}
                aria-hidden="true"
              />
            )}
            {gift ? "保存修改" : "创建礼物"}
          </button>
        </footer>
      </form>
    </AdminDialog>
  );
}
