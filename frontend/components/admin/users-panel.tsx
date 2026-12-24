"use client";

import { useCallback, useState, type FormEvent } from "react";
import { RefreshCw, Search } from "lucide-react";
import {
  CONTROL_CLASS,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PaginationControls,
  PanelHeader,
  StatusBadge,
  ToggleSwitch,
  isUnauthorized,
} from "@/components/admin/admin-shared";
import { useAdminPage } from "@/hooks/use-admin-page";
import { formatDate } from "@/lib/admin-format";
import { listAdminUsers, updateAdminUser } from "@/lib/admin-api";
import { describeError } from "@/lib/api";
import type { AdminUser, AdminUserUpdate } from "@/types/admin";

const PAGE_SIZE = 20;

type UserField = "platform_llm_enabled" | "platform_search_enabled" | "is_disabled";

function userInitial(user: AdminUser): string {
  return (user.display_name || user.email || "?").trim().slice(0, 1).toUpperCase();
}

function UserCounts({ user }: { user: AdminUser }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-[12px] text-fg2">
      <div className="flex items-center justify-between gap-2">
        <dt className="text-fg3">对话</dt>
        <dd className="font-semibold text-fg">{user.conversation_count}</dd>
      </div>
      <div className="flex items-center justify-between gap-2">
        <dt className="text-fg3">收礼人</dt>
        <dd className="font-semibold text-fg">{user.recipient_count}</dd>
      </div>
      <div className="flex items-center justify-between gap-2">
        <dt className="text-fg3">模型配置</dt>
        <dd className="font-semibold text-fg">{user.llm_config_count}</dd>
      </div>
      <div className="flex items-center justify-between gap-2">
        <dt className="text-fg3">搜索配置</dt>
        <dd className="font-semibold text-fg">{user.search_config_count}</dd>
      </div>
    </dl>
  );
}

function UserBadges({ user }: { user: AdminUser }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <StatusBadge tone={user.email_verified_at ? "green" : "warn"}>
        {user.email_verified_at ? "已验证" : "未验证"}
      </StatusBadge>
      <StatusBadge tone={user.is_disabled ? "warn" : "green"}>
        {user.is_disabled ? "已禁用" : "正常"}
      </StatusBadge>
    </div>
  );
}

function UserToggles({
  user,
  pending,
  onToggle,
}: {
  user: AdminUser;
  pending: { id: string; field: UserField } | null;
  onToggle: (field: UserField, next: boolean) => void;
}) {
  const busy = pending !== null;
  const pendingField = pending?.id === user.id ? pending.field : null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ToggleSwitch
        label="平台模型授权"
        ariaLabel={`平台模型授权：${user.email}`}
        checked={user.platform_llm_enabled}
        disabled={busy}
        pending={pendingField === "platform_llm_enabled"}
        onChange={(next) => onToggle("platform_llm_enabled", next)}
      />
      <ToggleSwitch
        label="平台搜索授权"
        ariaLabel={`平台搜索授权：${user.email}`}
        checked={user.platform_search_enabled}
        disabled={busy}
        pending={pendingField === "platform_search_enabled"}
        onChange={(next) => onToggle("platform_search_enabled", next)}
      />
      <ToggleSwitch
        label="禁用账号"
        ariaLabel={`禁用账号：${user.email}`}
        tone="danger"
        checked={user.is_disabled}
        disabled={busy}
        pending={pendingField === "is_disabled"}
        onChange={(next) => onToggle("is_disabled", next)}
      />
    </div>
  );
}

export function UsersPanel({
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
  const [page, setPage] = useState(0);
  const [overrides, setOverrides] = useState<Record<string, AdminUser>>({});
  const [pending, setPending] = useState<{ id: string; field: UserField } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(
    (authToken: string) =>
      listAdminUsers(authToken, { query, limit: PAGE_SIZE, offset: page * PAGE_SIZE }),
    [query, page],
  );
  const { data, loading, error, reload } = useAdminPage({
    token,
    key: `${query}:${page}`,
    load,
    onUnauthorized,
  });

  const users = (data?.items ?? []).map((user) => overrides[user.id] ?? user);
  const total = data?.total ?? 0;

  const refresh = () => {
    setOverrides({});
    setActionError(null);
    reload();
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionError(null);
    setOverrides({});
    setPage(0);
    onFilterChange(queryDraft.trim());
  };

  const patchUser = async (user: AdminUser, field: UserField, next: boolean) => {
    if (pending) return;
    if (field === "is_disabled" && next) {
      const confirmed = window.confirm(
        `确认禁用账号「${user.display_name || user.email}」？禁用后该用户会立即退出登录且无法再次登录，历史数据会保留。`,
      );
      if (!confirmed) return;
    }
    const patch: AdminUserUpdate =
      field === "platform_llm_enabled"
        ? { platform_llm_enabled: next }
        : field === "platform_search_enabled"
          ? { platform_search_enabled: next }
          : { is_disabled: next };
    setPending({ id: user.id, field });
    setActionError(null);
    try {
      const updated = await updateAdminUser(token, user.id, patch);
      setOverrides((previous) => ({ ...previous, [user.id]: updated }));
    } catch (updateError) {
      if (isUnauthorized(updateError)) {
        onUnauthorized();
        return;
      }
      setActionError(describeError(updateError));
    } finally {
      setPending(null);
    }
  };

  return (
    <section aria-labelledby="users-heading">
      <PanelHeader
        titleId="users-heading"
        eyebrow="访问控制"
        title="用户与授权"
        description={`共 ${total} 位注册用户。平台模型与搜索授权只做开关；禁用账号会立即让该用户退出登录并无法再次登录，历史数据保留。`}
        action={
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            aria-label="刷新用户列表"
            className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[12.5px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          >
            <RefreshCw
              className={loading ? "size-4 animate-spin motion-reduce:animate-none" : "size-4"}
              strokeWidth={2}
              aria-hidden="true"
            />
            刷新
          </button>
        }
      />

      <form
        className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center"
        onSubmit={submitSearch}
      >
        <label htmlFor="admin-user-search" className="sr-only">
          搜索用户邮箱或昵称
        </label>
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg3"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <input
            id="admin-user-search"
            value={queryDraft}
            onChange={(event) => setQueryDraft(event.target.value)}
            placeholder="搜索邮箱或昵称"
            maxLength={200}
            className={`${CONTROL_CLASS} pl-10`}
          />
        </div>
        <button
          type="submit"
          className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-5 text-[13px] font-medium text-fg hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          搜索
        </button>
      </form>

      {actionError && <ErrorBlock message={`操作失败：${actionError}`} onRetry={refresh} />}
      {error ? (
        <ErrorBlock message={`用户列表加载失败：${error}`} onRetry={refresh} />
      ) : loading ? (
        <LoadingBlock label="正在加载用户…" />
      ) : users.length === 0 ? (
        <EmptyBlock
          title="没有找到用户"
          description={
            query
              ? "调整搜索关键词后重试。"
              : "用户通过邀请码注册后会出现在这里，可在此授权平台资源或禁用账号。"
          }
        />
      ) : (
        <>
          <div className="mt-5 overflow-x-auto rounded-[20px] border border-[var(--glass-border)]">
            <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
              <thead className="bg-[var(--accent-soft)] text-[11px] font-semibold text-fg2">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    用户
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    使用数据
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    平台授权与账号状态
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="border-t border-[var(--glass-border)] align-top">
                    <td className="max-w-[300px] px-4 py-3.5">
                      <div className="flex items-start gap-3">
                        <span
                          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-semibold text-accent"
                          aria-hidden="true"
                        >
                          {userInitial(user)}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-fg">
                            {user.display_name || "未填写昵称"}
                          </p>
                          <p className="mt-0.5 truncate text-[12px] text-fg2">{user.email}</p>
                          <div className="mt-1.5">
                            <UserBadges user={user} />
                          </div>
                          <p className="mt-1.5 text-[11px] text-fg3">
                            注册于 {formatDate(user.created_at)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <UserCounts user={user} />
                    </td>
                    <td className="px-4 py-3.5">
                      <UserToggles
                        user={user}
                        pending={pending}
                        onToggle={(field, next) => void patchUser(user, field, next)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PaginationControls
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            onPageChange={(nextPage) => {
              setActionError(null);
              setOverrides({});
              setPage(nextPage);
            }}
            disabled={loading || pending !== null}
          />
        </>
      )}
    </section>
  );
}
