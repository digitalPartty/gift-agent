"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, MessagesSquare, Pencil, Plus, Trash2 } from "lucide-react";
import {
  Field,
  FormMessage,
  dangerButtonClass,
  fieldDescribedBy,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/auth/form-field";
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  SectionHeading,
  formatDateTime,
  stageLabel,
} from "@/components/account/account-ui";
import {
  deleteConversation,
  describeError,
  listConversations,
  updateConversation,
} from "@/lib/api";
import type { ConversationSummary } from "@/types/api";

export function AccountConversations() {
  const router = useRouter();
  const [items, setItems] = useState<ConversationSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [renameError, setRenameError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [status, setStatus] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const page = await listConversations(100, 0);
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

  const startEditing = (item: ConversationSummary) => {
    setEditingId(item.id);
    setDraftTitle(item.title || "");
    setRenameError("");
    setActionError("");
    setStatus("");
  };

  const handleRename = async (event: FormEvent<HTMLFormElement>, id: string) => {
    event.preventDefault();
    if (busyId) return;
    const title = draftTitle.trim();
    if (!title) {
      setRenameError("请输入对话标题");
      return;
    }
    if (title.length > 200) {
      setRenameError("对话标题不能超过 200 个字符");
      return;
    }

    setRenameError("");
    setActionError("");
    setStatus("");
    setBusyId(id);
    try {
      const updated = await updateConversation(id, { title });
      setItems((current) =>
        current.map((item) => (item.id === id ? { ...item, ...updated } : item)),
      );
      setEditingId(null);
      setStatus("对话已重命名。");
    } catch (caught) {
      setActionError(describeError(caught));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: ConversationSummary) => {
    if (busyId) return;
    if (
      !window.confirm(
        `确定删除对话「${item.title || "未命名对话"}」吗？对话中的消息和推荐将被删除，已收藏的快照会保留。`,
      )
    ) {
      return;
    }

    setActionError("");
    setStatus("");
    setBusyId(item.id);
    try {
      await deleteConversation(item.id);
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setTotal((current) => Math.max(0, current - 1));
      if (editingId === item.id) setEditingId(null);
      setStatus("对话已删除。");
    } catch (caught) {
      setActionError(describeError(caught));
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <LoadingBlock label="正在加载对话…" />;

  return (
    <div>
      <SectionHeading
        title="我的对话"
        description="继续之前的提案，或重命名、整理你的对话记录。"
        action={
          items.length > 0 ? (
            <button type="button" onClick={() => router.push("/")} className={primaryButtonClass}>
              <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
              新对话
            </button>
          ) : undefined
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
      ) : items.length === 0 ? (
        <div className="mt-5">
          <EmptyBlock
            icon={MessagesSquare}
            title="还没有对话"
            description="从第一条线索开始，让 Gift Agent 帮你把送礼这件事想清楚。"
            action={
              <button type="button" onClick={() => router.push("/")} className={primaryButtonClass}>
                <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                开始新对话
              </button>
            }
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

          <ul className="mt-4 space-y-3">
            {items.map((item) => {
              const busy = busyId === item.id;
              return (
                <li key={item.id} className="glass-card rounded-[22px] p-4 sm:p-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-[16px] leading-snug font-semibold tracking-[-0.01em] break-words text-fg">
                        {item.title || "未命名对话"}
                      </h3>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11.5px] text-fg3">
                        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 font-medium text-accent">
                          {stageLabel(item.stage)}
                        </span>
                        <span>{formatDateTime(item.updated_at)}</span>
                        <span>{item.message_count} 条消息</span>
                        {item.recommendation_count > 0 && (
                          <span>{item.recommendation_count} 个推荐</span>
                        )}
                        {item.recipient_name && <span>收礼人：{item.recipient_name}</span>}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => router.push(`/?conversation=${item.id}`)}
                        disabled={busyId !== null}
                        className={primaryButtonClass + " px-4"}
                      >
                        <ArrowRight className="size-4" strokeWidth={2} aria-hidden="true" />
                        继续
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        disabled={busyId !== null}
                        className={secondaryButtonClass}
                      >
                        <Pencil className="size-4" strokeWidth={1.9} aria-hidden="true" />
                        重命名
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        disabled={busyId !== null}
                        className={dangerButtonClass}
                      >
                        <Trash2 className="size-4" strokeWidth={1.9} aria-hidden="true" />
                        {busy ? "删除中…" : "删除"}
                      </button>
                    </div>
                  </div>

                  {editingId === item.id && (
                    <form
                      className="mt-4 flex flex-col gap-3 border-t border-[var(--ring-track)] pt-4 sm:flex-row sm:items-end"
                      noValidate
                      onSubmit={(event) => void handleRename(event, item.id)}
                    >
                      <Field
                        id={`rename-conversation-${item.id}`}
                        label="对话标题"
                        error={renameError}
                        className="flex-1"
                      >
                        <input
                          id={`rename-conversation-${item.id}`}
                          value={draftTitle}
                          onChange={(event) => setDraftTitle(event.target.value)}
                          aria-invalid={Boolean(renameError)}
                          aria-describedby={fieldDescribedBy(
                            `rename-conversation-${item.id}`,
                            renameError,
                          )}
                          className={inputClass}
                          disabled={busy}
                          autoFocus
                        />
                      </Field>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={busyId !== null}
                          className={primaryButtonClass}
                        >
                          {busy ? "正在保存…" : "保存"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setRenameError("");
                          }}
                          disabled={busy}
                          className={secondaryButtonClass}
                        >
                          取消
                        </button>
                      </div>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>

          {total > items.length && (
            <p className="mt-4 text-center text-[12px] text-fg3">
              仅显示最近 {items.length} 条对话，共 {total} 条。
            </p>
          )}
        </>
      )}
    </div>
  );
}
