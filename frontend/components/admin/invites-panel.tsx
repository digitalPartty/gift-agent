"use client";

import { useCallback, useState } from "react";
import { Ban, Check, Copy, LoaderCircle, Plus, RefreshCw, Sparkles } from "lucide-react";
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PaginationControls,
  PanelHeader,
  StatusBadge,
  isUnauthorized,
} from "@/components/admin/admin-shared";
import { useAdminPage } from "@/hooks/use-admin-page";
import { formatDate } from "@/lib/admin-format";
import { createAdminInvite, listAdminInvites, revokeAdminInvite } from "@/lib/admin-api";
import { describeError } from "@/lib/api";
import type { Invite, InviteCreated, InviteStatus } from "@/types/admin";

const PAGE_SIZE = 20;

const INVITE_STATUS: Record<InviteStatus, { label: string; tone: "accent" | "green" | "warn" }> = {
  unused: { label: "未使用", tone: "accent" },
  used: { label: "已使用", tone: "green" },
  revoked: { label: "已撤销", tone: "warn" },
};

function inviteStatusMeta(status: string): {
  label: string;
  tone: "accent" | "green" | "warn" | "muted";
} {
  return INVITE_STATUS[status as InviteStatus] ?? { label: status, tone: "muted" };
}

export function InvitesPanel({
  token,
  onUnauthorized,
}: {
  token: string;
  onUnauthorized: () => void;
}) {
  const [page, setPage] = useState(0);
  const [created, setCreated] = useState<InviteCreated | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(
    (authToken: string) =>
      listAdminInvites(authToken, { limit: PAGE_SIZE, offset: page * PAGE_SIZE }),
    [page],
  );
  const { data, loading, error, reload } = useAdminPage({
    token,
    key: `invites:${page}`,
    load,
    onUnauthorized,
  });

  const invites = data?.items ?? [];
  const total = data?.total ?? 0;

  const refresh = () => {
    setActionError(null);
    reload();
  };

  const generate = async () => {
    if (generating) return;
    setGenerating(true);
    setActionError(null);
    setCopyError(null);
    setCopied(false);
    try {
      const result = await createAdminInvite(token);
      setCreated(result);
      if (page !== 0) setPage(0);
      else reload();
    } catch (generateError) {
      if (isUnauthorized(generateError)) {
        onUnauthorized();
        return;
      }
      setActionError(describeError(generateError));
    } finally {
      setGenerating(false);
    }
  };

  const copyCode = async () => {
    if (!created) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("当前环境不支持剪贴板");
      }
      await navigator.clipboard.writeText(created.code);
      setCopied(true);
      setCopyError(null);
    } catch {
      setCopied(false);
      setCopyError("复制失败，请手动选中上方邀请码后复制。");
    }
  };

  const revoke = async (invite: Invite) => {
    if (pendingId) return;
    const confirmed = window.confirm(
      `确认撤销邀请码「${invite.code_prefix}…」？撤销后该邀请码将无法用于注册，且不可恢复。`,
    );
    if (!confirmed) return;
    setPendingId(invite.id);
    setActionError(null);
    try {
      await revokeAdminInvite(token, invite.id);
      reload();
    } catch (revokeError) {
      if (isUnauthorized(revokeError)) {
        onUnauthorized();
        return;
      }
      setActionError(describeError(revokeError));
    } finally {
      setPendingId(null);
    }
  };

  return (
    <section aria-labelledby="invites-heading">
      <PanelHeader
        titleId="invites-heading"
        eyebrow="注册入口"
        title="邀请码"
        description="新用户必须凭一次性邀请码注册。生成后明文只显示这一次，服务端只保存哈希；未使用的邀请码可以撤销。"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              aria-label="刷新邀请码列表"
              className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
            >
              <RefreshCw
                className={loading ? "size-4 animate-spin motion-reduce:animate-none" : "size-4"}
                strokeWidth={2}
                aria-hidden="true"
              />
              刷新
            </button>
            <button
              type="button"
              onClick={() => void generate()}
              disabled={generating}
              className="pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent-fill px-4 text-[13px] font-semibold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
            >
              {generating ? (
                <LoaderCircle
                  className="size-4 animate-spin motion-reduce:animate-none"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              ) : (
                <Plus className="size-4" strokeWidth={2.2} aria-hidden="true" />
              )}
              {generating ? "正在生成…" : "生成邀请码"}
            </button>
          </div>
        }
      />

      {actionError && <ErrorBlock message={`操作失败：${actionError}`} onRetry={refresh} />}

      {created && (
        <section
          aria-labelledby="invite-created-heading"
          className="mt-5 rounded-[22px] border border-[var(--accent)] bg-[var(--accent-soft)] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="invite-created-heading"
                className="flex items-center gap-1.5 text-[12px] font-semibold text-accent"
              >
                <Sparkles className="size-3.5" strokeWidth={2} aria-hidden="true" />
                新邀请码已生成
              </h2>
              <p className="mt-1 text-[12px] leading-relaxed text-fg2">
                邀请码只显示这一次，请立即复制保存；离开或刷新页面后无法再次查看。
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCreated(null);
                setCopied(false);
                setCopyError(null);
              }}
              className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              我已保存，收起
            </button>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code
              aria-label="新生成的邀请码"
              className="min-w-0 flex-1 rounded-[14px] bg-[var(--glass-strong)] px-4 py-3 text-[15px] font-semibold tracking-[0.08em] break-all text-fg select-all"
            >
              {created.code}
            </code>
            <button
              type="button"
              onClick={() => void copyCode()}
              className="pressable inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-accent-fill px-4 text-[13px] font-semibold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {copied ? (
                <Check className="size-4" strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <Copy className="size-4" strokeWidth={1.9} aria-hidden="true" />
              )}
              {copied ? "已复制" : "复制邀请码"}
            </button>
          </div>

          <p role="status" aria-live="polite" className="mt-2 text-[12px] text-fg2">
            {copied ? "已复制到剪贴板。" : "也可以直接选中上方邀请码手动复制。"}
          </p>
          {copyError && (
            <p role="alert" className="mt-2 text-[12px] leading-relaxed text-warn">
              {copyError}
            </p>
          )}
          <p className="mt-2 text-[11.5px] text-fg3">
            创建时间：{formatDate(created.invite.created_at)} · 前缀 {created.invite.code_prefix}…
          </p>
        </section>
      )}

      {error ? (
        <ErrorBlock message={`邀请码加载失败：${error}`} onRetry={refresh} />
      ) : loading ? (
        <LoadingBlock label="正在加载邀请码…" />
      ) : invites.length === 0 ? (
        <EmptyBlock
          title="还没有邀请码"
          description="点右上角「生成邀请码」，把一次性邀请码发给要注册的用户。"
        />
      ) : (
        <>
          <ul className="mt-5 grid gap-3 lg:grid-cols-2">
            {invites.map((invite) => {
              const meta = inviteStatusMeta(invite.status);
              return (
                <li key={invite.id} className="glass-card flex flex-col rounded-[20px] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-fg3">邀请码前缀</p>
                      <p className="mt-0.5 text-[15px] font-semibold tracking-[0.08em] text-fg">
                        {invite.code_prefix}…
                      </p>
                    </div>
                    <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                  </div>

                  <dl className="mt-3 space-y-1.5 text-[12px] leading-relaxed">
                    <div className="flex gap-2">
                      <dt className="w-16 shrink-0 text-fg3">创建</dt>
                      <dd className="text-fg2">{formatDate(invite.created_at)}</dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-16 shrink-0 text-fg3">使用</dt>
                      <dd className="text-fg2">
                        {invite.used_at ? formatDate(invite.used_at) : "尚未使用"}
                      </dd>
                    </div>
                    {invite.used_by_email && (
                      <div className="flex gap-2">
                        <dt className="w-16 shrink-0 text-fg3">使用者</dt>
                        <dd className="min-w-0 break-all text-fg2">{invite.used_by_email}</dd>
                      </div>
                    )}
                    {invite.revoked_at && (
                      <div className="flex gap-2">
                        <dt className="w-16 shrink-0 text-fg3">撤销</dt>
                        <dd className="text-fg2">{formatDate(invite.revoked_at)}</dd>
                      </div>
                    )}
                  </dl>

                  {invite.status === "unused" && (
                    <div className="mt-3 flex justify-end border-t border-[var(--glass-border)] pt-3">
                      <button
                        type="button"
                        onClick={() => void revoke(invite)}
                        disabled={pendingId !== null}
                        aria-label={`撤销邀请码 ${invite.code_prefix}`}
                        className="pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-warn focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {pendingId === invite.id ? (
                          <LoaderCircle
                            className="size-3.5 animate-spin motion-reduce:animate-none"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        ) : (
                          <Ban className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                        )}
                        撤销
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <PaginationControls
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={(nextPage) => {
              setActionError(null);
              setPage(nextPage);
            }}
            disabled={loading || pendingId !== null}
          />
        </>
      )}
    </section>
  );
}
