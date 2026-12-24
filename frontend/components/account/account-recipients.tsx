"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  LoaderCircle,
  MessageCirclePlus,
  Pencil,
  Plus,
  Trash2,
  UsersRound,
  Wallet,
} from "lucide-react";
import {
  Field,
  FormMessage,
  dangerButtonClass,
  fieldDescribedBy,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
  textareaClass,
} from "@/components/auth/form-field";
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  SectionHeading,
  asNumber,
  asStringArray,
  asText,
  formatBudget,
  formatDateTime,
  splitListInput,
} from "@/components/account/account-ui";
import {
  createConversation,
  createRecipient,
  deleteRecipient,
  describeError,
  listRecipients,
  updateRecipient,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Recipient, RecipientProfile } from "@/types/api";

interface RecipientFormState {
  name: string;
  relation: string;
  birthday: string;
  occasion_text: string;
  budget_min: string;
  budget_max: string;
  interests: string;
  taboos: string;
  already_has: string;
  gift_goal: string;
}

const EMPTY_FORM: RecipientFormState = {
  name: "",
  relation: "",
  birthday: "",
  occasion_text: "",
  budget_min: "",
  budget_max: "",
  interests: "",
  taboos: "",
  already_has: "",
  gift_goal: "",
};

function formFromRecipient(recipient: Recipient): RecipientFormState {
  const profile = recipient.profile ?? {};
  const min = asNumber(profile.budget_min);
  const max = asNumber(profile.budget_max);
  return {
    name: recipient.name ?? "",
    relation: recipient.relation ?? "",
    birthday: recipient.birthday ?? "",
    occasion_text: asText(profile.occasion_text),
    budget_min: min === null ? "" : String(min),
    budget_max: max === null ? "" : String(max),
    interests: asStringArray(profile.interests).join("，"),
    taboos: asStringArray(profile.taboos).join("，"),
    already_has: asStringArray(profile.already_has).join("，"),
    gift_goal: asText(profile.gift_goal),
  };
}

function parseBudget(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  return Number(trimmed);
}

export function AccountRecipients() {
  const router = useRouter();
  const [items, setItems] = useState<Recipient[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<RecipientFormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formMessage, setFormMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [status, setStatus] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const page = await listRecipients(100, 0);
        if (active) {
          setItems(page.items);
          setTotal(page.total);
        }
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

  const setField = (field: keyof RecipientFormState, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setFormMessage("");
    setFormOpen(true);
    setActionError("");
    setStatus("");
  };

  const openEdit = (recipient: Recipient) => {
    setEditingId(recipient.id);
    setForm(formFromRecipient(recipient));
    setFormErrors({});
    setFormMessage("");
    setFormOpen(true);
    setActionError("");
    setStatus("");
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setFormErrors({});
    setFormMessage("");
  };

  const validate = (): Record<string, string> => {
    const next: Record<string, string> = {};
    const name = form.name.trim();
    if (!name) next.name = "请输入称呼";
    else if (name.length > 100) next.name = "称呼不能超过 100 个字符";
    if (form.relation.trim().length > 40) next.relation = "关系不能超过 40 个字符";
    if (form.birthday && !/^\d{4}-\d{2}-\d{2}$/.test(form.birthday)) {
      next.birthday = "请选择有效的生日日期";
    }
    const min = parseBudget(form.budget_min);
    const max = parseBudget(form.budget_max);
    if (min !== null && (Number.isNaN(min) || min < 0)) {
      next.budget_min = "请输入有效的非负预算金额";
    }
    if (max !== null && (Number.isNaN(max) || max < 0)) {
      next.budget_max = "请输入有效的非负预算金额";
    }
    if (min !== null && max !== null && !Number.isNaN(min) && !Number.isNaN(max) && min > max) {
      next.budget_max = "最高预算不能低于最低预算";
    }
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const nextErrors = validate();
    setFormErrors(nextErrors);
    setFormMessage("");
    if (Object.keys(nextErrors).length > 0) return;

    const existing = editingId ? items.find((item) => item.id === editingId) : undefined;
    const profile: RecipientProfile = {
      ...(existing?.profile ?? {}),
      occasion_text: form.occasion_text.trim() || null,
      budget_min: parseBudget(form.budget_min),
      budget_max: parseBudget(form.budget_max),
      interests: splitListInput(form.interests),
      taboos: splitListInput(form.taboos),
      already_has: splitListInput(form.already_has),
      gift_goal: form.gift_goal.trim() || null,
    };
    const payload = {
      name: form.name.trim(),
      relation: form.relation.trim() || null,
      birthday: form.birthday || null,
      profile,
    };

    setSaving(true);
    setActionError("");
    setStatus("");
    try {
      if (editingId) {
        const updated = await updateRecipient(editingId, payload);
        setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        setStatus("收礼人档案已更新。");
      } else {
        const created = await createRecipient(payload);
        setItems((current) => [created, ...current]);
        setTotal((current) => current + 1);
        setStatus("收礼人档案已创建。");
      }
      closeForm();
    } catch (caught) {
      setFormMessage(describeError(caught));
    } finally {
      setSaving(false);
    }
  };

  const handleStartConversation = async (recipient: Recipient) => {
    if (busyId) return;
    setActionError("");
    setStatus("");
    setBusyId(`chat-${recipient.id}`);
    try {
      const detail = await createConversation({ recipient_id: recipient.id });
      router.push(`/?conversation=${detail.id}`);
    } catch (caught) {
      setActionError(describeError(caught));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (recipient: Recipient) => {
    if (busyId) return;
    if (!window.confirm(`确定删除收礼人档案「${recipient.name || "未命名档案"}」吗？`)) return;
    setActionError("");
    setStatus("");
    setBusyId(`delete-${recipient.id}`);
    try {
      await deleteRecipient(recipient.id);
      setItems((current) => current.filter((item) => item.id !== recipient.id));
      setTotal((current) => Math.max(0, current - 1));
      if (editingId === recipient.id) closeForm();
      setStatus("收礼人档案已删除。");
    } catch (caught) {
      setActionError(describeError(caught));
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingBlock label="正在加载收礼人档案…" />;

  return (
    <div>
      <SectionHeading
        title="收礼人档案"
        description="手动记录你在意的人，或在对话中自动沉淀。新建对话时可以直接带入画像。"
        action={
          <button type="button" onClick={openCreate} className={primaryButtonClass}>
            <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
            新建档案
          </button>
        }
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
          <div className="mt-4 space-y-2" aria-live="polite">
            {actionError && (
              <FormMessage
                tone="error"
                className="rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-2.5"
              >
                {actionError}
              </FormMessage>
            )}
            {status && <FormMessage tone="success">{status}</FormMessage>}
          </div>

          {formOpen && (
            <form
              className="glass-card mt-4 rounded-[22px] p-4 sm:p-5"
              noValidate
              onSubmit={handleSubmit}
            >
              <div>
                <h3 className="text-[16px] font-semibold tracking-[-0.01em] text-fg">
                  {editingId ? "编辑收礼人档案" : "新建收礼人档案"}
                </h3>
                <p className="mt-1 text-[12px] leading-relaxed text-fg2">
                  兴趣、禁忌、已有物品可以用逗号分隔。未填写的画像项会留空。
                </p>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field id="recipient-name" label="称呼" error={formErrors.name}>
                  <input
                    id="recipient-name"
                    value={form.name}
                    onChange={(event) => setField("name", event.target.value)}
                    aria-invalid={Boolean(formErrors.name)}
                    aria-describedby={fieldDescribedBy("recipient-name", formErrors.name)}
                    placeholder="例如：小周"
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
                <Field id="recipient-relation" label="关系" error={formErrors.relation} optional>
                  <input
                    id="recipient-relation"
                    value={form.relation}
                    onChange={(event) => setField("relation", event.target.value)}
                    aria-invalid={Boolean(formErrors.relation)}
                    aria-describedby={fieldDescribedBy("recipient-relation", formErrors.relation)}
                    placeholder="例如：女朋友、同事"
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
                <Field id="recipient-birthday" label="生日" error={formErrors.birthday} optional>
                  <input
                    id="recipient-birthday"
                    type="date"
                    value={form.birthday}
                    onChange={(event) => setField("birthday", event.target.value)}
                    aria-invalid={Boolean(formErrors.birthday)}
                    aria-describedby={fieldDescribedBy("recipient-birthday", formErrors.birthday)}
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
                <Field id="recipient-occasion" label="场合" optional>
                  <input
                    id="recipient-occasion"
                    value={form.occasion_text}
                    onChange={(event) => setField("occasion_text", event.target.value)}
                    placeholder="例如：生日、纪念日、乔迁"
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
                <Field
                  id="recipient-budget-min"
                  label="最低预算"
                  error={formErrors.budget_min}
                  optional
                >
                  <input
                    id="recipient-budget-min"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="1"
                    value={form.budget_min}
                    onChange={(event) => setField("budget_min", event.target.value)}
                    aria-invalid={Boolean(formErrors.budget_min)}
                    aria-describedby={fieldDescribedBy(
                      "recipient-budget-min",
                      formErrors.budget_min,
                    )}
                    placeholder="例如：200"
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
                <Field
                  id="recipient-budget-max"
                  label="最高预算"
                  error={formErrors.budget_max}
                  optional
                >
                  <input
                    id="recipient-budget-max"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="1"
                    value={form.budget_max}
                    onChange={(event) => setField("budget_max", event.target.value)}
                    aria-invalid={Boolean(formErrors.budget_max)}
                    aria-describedby={fieldDescribedBy(
                      "recipient-budget-max",
                      formErrors.budget_max,
                    )}
                    placeholder="例如：500"
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
                <Field id="recipient-interests" label="兴趣" hint="用逗号分隔" optional>
                  <input
                    id="recipient-interests"
                    value={form.interests}
                    onChange={(event) => setField("interests", event.target.value)}
                    aria-describedby="recipient-interests-hint"
                    placeholder="摄影，城市漫步，咖啡"
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
                <Field id="recipient-taboos" label="禁忌" hint="用逗号分隔" optional>
                  <input
                    id="recipient-taboos"
                    value={form.taboos}
                    onChange={(event) => setField("taboos", event.target.value)}
                    aria-describedby="recipient-taboos-hint"
                    placeholder="香味敏感，不喝酒"
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
                <Field
                  id="recipient-already-has"
                  label="已经有"
                  hint="用逗号分隔"
                  optional
                  className="sm:col-span-2"
                >
                  <input
                    id="recipient-already-has"
                    value={form.already_has}
                    onChange={(event) => setField("already_has", event.target.value)}
                    aria-describedby="recipient-already-has-hint"
                    placeholder="微单相机，机械键盘"
                    className={inputClass}
                    disabled={saving}
                  />
                </Field>
                <Field
                  id="recipient-gift-goal"
                  label="送礼目标"
                  hint="想通过这份礼物表达什么？"
                  optional
                  className="sm:col-span-2"
                >
                  <textarea
                    id="recipient-gift-goal"
                    value={form.gift_goal}
                    onChange={(event) => setField("gift_goal", event.target.value)}
                    aria-describedby="recipient-gift-goal-hint"
                    placeholder="例如：让她感受到被理解，同时实用不占地方"
                    className={textareaClass}
                    disabled={saving}
                  />
                </Field>
              </div>

              {formMessage && (
                <FormMessage
                  tone="error"
                  className="mt-4 rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-2.5"
                >
                  {formMessage}
                </FormMessage>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button type="submit" disabled={saving} className={primaryButtonClass}>
                  {saving ? (
                    <LoaderCircle
                      className="size-4 animate-spin motion-reduce:animate-none"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : null}
                  {saving ? "正在保存…" : editingId ? "保存修改" : "创建档案"}
                </button>
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className={secondaryButtonClass}
                >
                  取消
                </button>
              </div>
            </form>
          )}

          {items.length === 0 && !formOpen ? (
            <div className="mt-5">
              <EmptyBlock
                icon={UsersRound}
                title="还没有收礼人档案"
                description="手动新建，或在对话中聊到的人会自动沉淀到这里。下次送礼可以直接带入画像。"
                action={
                  <button type="button" onClick={openCreate} className={primaryButtonClass}>
                    <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                    新建档案
                  </button>
                }
              />
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {items.map((recipient) => {
                const profile = recipient.profile ?? {};
                const occasion = asText(profile.occasion_text);
                const giftGoal = asText(profile.gift_goal);
                const budget = formatBudget(
                  asNumber(profile.budget_min),
                  asNumber(profile.budget_max),
                );
                const interests = asStringArray(profile.interests);
                const taboos = asStringArray(profile.taboos);
                const alreadyHas = asStringArray(profile.already_has);
                const hasProfile = Boolean(
                  occasion ||
                  giftGoal ||
                  budget ||
                  interests.length > 0 ||
                  taboos.length > 0 ||
                  alreadyHas.length > 0,
                );
                const chatBusy = busyId === `chat-${recipient.id}`;
                const deleteBusy = busyId === `delete-${recipient.id}`;

                return (
                  <li key={recipient.id} className="glass-card rounded-[22px] p-4 sm:p-5">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[17px] leading-snug font-semibold tracking-[-0.01em] break-words text-fg">
                            {recipient.name || "未命名档案"}
                          </h3>
                          {recipient.relation && (
                            <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-accent">
                              {recipient.relation}
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-fg3">
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays
                              className="size-3.5"
                              strokeWidth={1.9}
                              aria-hidden="true"
                            />
                            生日：{recipient.birthday || "未填写"}
                          </span>
                          <span>更新于 {formatDateTime(recipient.updated_at)}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleStartConversation(recipient)}
                          disabled={busyId !== null}
                          className={primaryButtonClass + " px-4"}
                        >
                          {chatBusy ? (
                            <LoaderCircle
                              className="size-4 animate-spin motion-reduce:animate-none"
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          ) : (
                            <MessageCirclePlus
                              className="size-4"
                              strokeWidth={1.9}
                              aria-hidden="true"
                            />
                          )}
                          {chatBusy ? "正在新建…" : "用此档案新建对话"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(recipient)}
                          disabled={busyId !== null}
                          className={secondaryButtonClass}
                        >
                          <Pencil className="size-4" strokeWidth={1.9} aria-hidden="true" />
                          编辑
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(recipient)}
                          disabled={busyId !== null}
                          className={dangerButtonClass}
                        >
                          <Trash2 className="size-4" strokeWidth={1.9} aria-hidden="true" />
                          {deleteBusy ? "删除中…" : "删除"}
                        </button>
                      </div>
                    </div>

                    {hasProfile ? (
                      <dl className="mt-4 grid gap-2.5 sm:grid-cols-2">
                        {occasion && (
                          <div>
                            <dt className="text-[11px] font-medium text-fg3">场合</dt>
                            <dd className="mt-0.5 text-[12.5px] leading-relaxed text-fg">
                              {occasion}
                            </dd>
                          </div>
                        )}
                        {budget && (
                          <div>
                            <dt className="flex items-center gap-1 text-[11px] font-medium text-fg3">
                              <Wallet className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                              预算
                            </dt>
                            <dd className="mt-0.5 text-[12.5px] leading-relaxed text-fg">
                              {budget}
                            </dd>
                          </div>
                        )}
                        {giftGoal && (
                          <div className="sm:col-span-2">
                            <dt className="text-[11px] font-medium text-fg3">送礼目标</dt>
                            <dd className="mt-0.5 text-[12.5px] leading-relaxed text-fg">
                              {giftGoal}
                            </dd>
                          </div>
                        )}
                        <ProfileTagList label="兴趣" items={interests} tone="accent" />
                        <ProfileTagList label="禁忌" items={taboos} tone="warn" />
                        <ProfileTagList
                          label="已经有"
                          items={alreadyHas}
                          tone="green"
                          className="sm:col-span-2"
                        />
                      </dl>
                    ) : (
                      <p className="mt-3 text-[12.5px] leading-relaxed text-fg3">
                        画像还比较空，可以点“编辑”补充场合、预算、兴趣与禁忌。
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {total > items.length && (
            <p className="mt-4 text-center text-[12px] text-fg3">
              仅显示前 {items.length} 条档案，共 {total} 条。
            </p>
          )}
        </>
      )}
    </div>
  );
}

function ProfileTagList({
  label,
  items,
  tone,
  className,
}: {
  label: string;
  items: string[];
  tone: "accent" | "warn" | "green";
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <div className={className}>
      <dt className="text-[11px] font-medium text-fg3">{label}</dt>
      <dd className="mt-1 flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span
            key={item}
            className={cn(
              "rounded-full px-2.5 py-1 text-[11.5px] font-medium",
              tone === "accent" && "bg-[var(--accent-soft)] text-accent",
              tone === "warn" && "bg-[var(--warn-soft)] text-warn",
              tone === "green" && "bg-[var(--green-soft)] text-green",
            )}
          >
            {item}
          </span>
        ))}
      </dd>
    </div>
  );
}
