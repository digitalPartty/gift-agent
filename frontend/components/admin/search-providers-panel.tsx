"use client";

import { useCallback, useState, type FormEvent } from "react";
import {
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { AdminDialog } from "@/components/admin/admin-dialog";
import {
  CONTROL_CLASS,
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PanelHeader,
  StatusBadge,
  ToggleSwitch,
  isUnauthorized,
} from "@/components/admin/admin-shared";
import { useAdminPage } from "@/hooks/use-admin-page";
import { formatDate } from "@/lib/admin-format";
import {
  createAdminSearchProvider,
  deleteAdminSearchProvider,
  listAdminSearchProviders,
  updateAdminSearchProvider,
} from "@/lib/admin-api";
import { describeError } from "@/lib/api";
import {
  SEARCH_PROVIDER_IDS,
  SEARCH_PROVIDERS,
  type SearchProviderId,
} from "@/lib/search-providers";
import {
  type SearchProvider,
  type SearchProviderCreate,
  type SearchProviderUpdate,
} from "@/types/admin";

function isSearchProviderId(value: string): value is SearchProviderId {
  return (SEARCH_PROVIDER_IDS as readonly string[]).includes(value);
}

function providerMeta(value: string): { label: string; description: string } {
  const match = SEARCH_PROVIDERS.find((item) => item.value === value);
  return match ?? { label: value, description: "平台搜索资源" };
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function SearchProvidersPanel({
  token,
  onUnauthorized,
}: {
  token: string;
  onUnauthorized: () => void;
}) {
  const load = useCallback((authToken: string) => listAdminSearchProviders(authToken), []);
  const { data, loading, error, reload } = useAdminPage({
    token,
    key: "search-providers",
    load,
    onUnauthorized,
  });
  const providers = data?.items ?? [];
  const total = data?.total ?? providers.length;

  const [dialogState, setDialogState] = useState<{ provider: SearchProvider | null } | undefined>(
    undefined,
  );
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const configured = new Set(providers.map((provider) => provider.provider));
  const allConfigured = SEARCH_PROVIDERS.every((item) => configured.has(item.value));

  const refresh = () => {
    setActionError(null);
    reload();
  };

  const toggleActive = async (provider: SearchProvider) => {
    if (pendingId) return;
    setPendingId(provider.id);
    setActionError(null);
    try {
      await updateAdminSearchProvider(token, provider.id, { is_active: !provider.is_active });
      reload();
    } catch (toggleError) {
      if (isUnauthorized(toggleError)) {
        onUnauthorized();
        return;
      }
      setActionError(describeError(toggleError));
    } finally {
      setPendingId(null);
    }
  };

  const remove = async (provider: SearchProvider) => {
    if (pendingId) return;
    const confirmed = window.confirm(
      `确认删除搜索资源「${provider.display_name}」？删除后使用该资源的用户将无法继续搜索，需要重新选择资源；此操作不可撤销。`,
    );
    if (!confirmed) return;
    setPendingId(provider.id);
    setActionError(null);
    try {
      await deleteAdminSearchProvider(token, provider.id);
      reload();
    } catch (deleteError) {
      if (isUnauthorized(deleteError)) {
        onUnauthorized();
        return;
      }
      setActionError(describeError(deleteError));
    } finally {
      setPendingId(null);
    }
  };

  return (
    <section aria-labelledby="search-providers-heading">
      <PanelHeader
        titleId="search-providers-heading"
        eyebrow="平台资源"
        title="平台搜索资源"
        description={`共 ${total} 个平台搜索资源。平台可用表示获得搜索授权的用户可以在前台选用，可同时启用多个；API Key 只写不读，仅显示脱敏结果。`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              aria-label="刷新平台搜索资源"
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
              onClick={() => setDialogState({ provider: null })}
              disabled={allConfigured || loading}
              title={allConfigured ? "六家搜索提供商均已添加" : undefined}
              className="pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent-fill px-4 text-[13px] font-semibold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Plus className="size-4" strokeWidth={2.2} aria-hidden="true" />
              添加搜索资源
            </button>
          </div>
        }
      />

      {allConfigured && (
        <p className="mt-4 rounded-[16px] bg-[var(--accent-soft)] px-3.5 py-2.5 text-[12px] leading-relaxed text-fg2">
          六家搜索提供商都已添加，可编辑密钥、地址，或切换各自的平台可用状态。
        </p>
      )}
      {actionError && <ErrorBlock message={`操作失败：${actionError}`} onRetry={refresh} />}

      {error ? (
        <ErrorBlock message={`平台搜索资源加载失败：${error}`} onRetry={refresh} />
      ) : loading ? (
        <LoadingBlock label="正在加载平台搜索资源…" />
      ) : providers.length === 0 ? (
        <EmptyBlock
          title="还没有平台搜索资源"
          description="点右上角「添加搜索资源」，从 Firecrawl、Tavily、Exa、Serper、博查、SearXNG 中选择并配置。Firecrawl 的 API Key 可留空，使用原版免密搜索。"
        />
      ) : (
        <>
          <div className="mt-5 grid gap-3 lg:grid-cols-2">
            {providers.map((provider) => {
              const meta = providerMeta(provider.provider);
              const isSearxng = provider.provider === "searxng";
              return (
                <article key={provider.id} className="glass-card flex flex-col rounded-[22px] p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-[11px] font-semibold text-accent">{meta.label}</p>
                        <span className="glass-pill rounded-full px-2 py-0.5 text-[10.5px] font-medium text-fg3">
                          {provider.provider}
                        </span>
                      </div>
                      <h2 className="mt-0.5 truncate text-[18px] font-semibold tracking-[-0.02em] text-fg">
                        {provider.display_name}
                      </h2>
                      <p className="mt-0.5 text-[11.5px] text-fg3">{meta.description}</p>
                    </div>
                    <StatusBadge tone={provider.is_active ? "green" : "muted"}>
                      {provider.is_active ? "平台可用" : "平台停用"}
                    </StatusBadge>
                  </div>

                  <dl className="mt-3 space-y-1.5 text-[12px] leading-relaxed">
                    <div className="flex gap-2">
                      <dt className="flex w-20 shrink-0 items-center gap-1 text-fg3">
                        <Globe className="size-3" strokeWidth={1.9} aria-hidden="true" />
                        基础 URL
                      </dt>
                      <dd className="min-w-0 break-all text-fg2">
                        {provider.base_url || (isSearxng ? "未设置" : "使用官方默认地址")}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="flex w-20 shrink-0 items-center gap-1 text-fg3">
                        <KeyRound className="size-3" strokeWidth={1.9} aria-hidden="true" />
                        API 密钥
                      </dt>
                      <dd className="min-w-0 break-all text-fg2">
                        {isSearxng
                          ? "SearXNG 不需要 API Key"
                          : provider.api_key_set
                            ? provider.api_key_masked
                            : provider.provider === "firecrawl"
                              ? "原版免密搜索"
                              : "未设置"}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="w-20 shrink-0 text-fg3">更新时间</dt>
                      <dd className="text-fg2">{formatDate(provider.updated_at)}</dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--glass-border)] pt-4">
                    <ToggleSwitch
                      label="平台可用"
                      ariaLabel={`${provider.display_name} 平台可用`}
                      checked={provider.is_active}
                      disabled={pendingId !== null}
                      pending={pendingId === provider.id}
                      onChange={() => void toggleActive(provider)}
                    />
                    <button
                      type="button"
                      onClick={() => setDialogState({ provider })}
                      disabled={pendingId !== null}
                      aria-label={`编辑 ${provider.display_name}`}
                      className="pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                    >
                      <Pencil className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                      编辑
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(provider)}
                      disabled={pendingId !== null}
                      aria-label={`删除 ${provider.display_name}`}
                      className="pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-warn focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                    >
                      <Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                      删除
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
          {total > providers.length && (
            <p className="mt-3 text-[12px] text-fg3">
              当前显示 {providers.length} / {total} 个资源。
            </p>
          )}
        </>
      )}

      {dialogState && (
        <SearchProviderDialog
          key={dialogState.provider?.id ?? "new"}
          token={token}
          provider={dialogState.provider}
          existingProviders={providers.map((provider) => provider.provider)}
          onClose={() => setDialogState(undefined)}
          onUnauthorized={onUnauthorized}
          onSaved={() => {
            setDialogState(undefined);
            reload();
          }}
        />
      )}
    </section>
  );
}

function SearchProviderDialog({
  token,
  provider,
  existingProviders,
  onClose,
  onSaved,
  onUnauthorized,
}: {
  token: string;
  provider: SearchProvider | null;
  existingProviders: string[];
  onClose: () => void;
  onSaved: () => void;
  onUnauthorized: () => void;
}) {
  const firstAvailable = SEARCH_PROVIDERS.find(
    (item) => !existingProviders.includes(item.value),
  )?.value;
  const [providerId, setProviderId] = useState<SearchProviderId>(
    provider
      ? isSearchProviderId(provider.provider)
        ? provider.provider
        : (firstAvailable ?? "firecrawl")
      : (firstAvailable ?? "firecrawl"),
  );
  const [displayName, setDisplayName] = useState(provider?.display_name ?? "");
  const [baseUrl, setBaseUrl] = useState(provider?.base_url ?? "");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [isActive, setIsActive] = useState(provider?.is_active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const meta = providerMeta(providerId);
  const isSearxng = providerId === "searxng";
  const needsApiKey = !provider || provider.provider !== providerId || !provider.api_key_set;
  const apiKeyOptional = isSearxng || providerId === "firecrawl";

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = displayName.trim();
    const trimmedBaseUrl = baseUrl.trim();
    const trimmedKey = apiKey.trim();

    if (!trimmedName) return setError("请填写显示名称。");
    if (!providerId) return setError("请选择搜索提供商。");
    if (isSearxng && !trimmedBaseUrl) {
      return setError("SearXNG 需要填写基础 URL。");
    }
    if (trimmedBaseUrl && !isHttpUrl(trimmedBaseUrl)) {
      return setError("基础 URL 需要以 http:// 或 https:// 开头。");
    }
    if (!apiKeyOptional && !trimmedKey && needsApiKey) {
      return setError("请填写 API Key。");
    }

    setSaving(true);
    setError(null);
    try {
      if (provider) {
        const patch: SearchProviderUpdate = {};
        if (trimmedName !== provider.display_name) patch.display_name = trimmedName;
        if (trimmedBaseUrl !== (provider.base_url ?? "")) {
          patch.base_url = trimmedBaseUrl || null;
        }
        if (trimmedKey) patch.api_key = trimmedKey;
        if (isActive !== provider.is_active) patch.is_active = isActive;
        if (Object.keys(patch).length > 0) {
          await updateAdminSearchProvider(token, provider.id, patch);
        }
      } else {
        const payload: SearchProviderCreate = {
          provider: providerId,
          display_name: trimmedName,
          is_active: isActive,
        };
        if (isSearxng) {
          payload.base_url = trimmedBaseUrl;
        } else {
          payload.api_key = trimmedKey;
          if (trimmedBaseUrl) payload.base_url = trimmedBaseUrl;
        }
        await createAdminSearchProvider(token, payload);
      }
      onSaved();
    } catch (saveError) {
      if (isUnauthorized(saveError)) {
        onUnauthorized();
        return;
      }
      setError(describeError(saveError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminDialog onClose={onClose} closeDisabled={saving} labelledBy="search-provider-dialog-title">
      <form className="flex flex-col" onSubmit={(event) => void submit(event)}>
        <header className="flex items-start justify-between gap-4 border-b border-[var(--glass-border)] px-5 py-5 sm:px-7">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-accent">搜索资源</p>
            <h2
              id="search-provider-dialog-title"
              className="mt-1 text-[24px] font-semibold tracking-[-0.03em]"
            >
              {provider ? "编辑搜索资源" : "添加搜索资源"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="关闭搜索资源编辑"
            className="pressable glass-pill inline-flex size-11 shrink-0 items-center justify-center rounded-full text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          >
            <X className="size-[18px]" strokeWidth={1.9} aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-5 px-5 py-5 sm:px-7">
          {error && (
            <p
              role="alert"
              className="rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-3 text-[13px] leading-relaxed text-warn"
            >
              {error}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="search-provider-kind"
                className="mb-1.5 block text-[12px] font-medium text-fg2"
              >
                搜索提供商
              </label>
              <select
                id="search-provider-kind"
                value={providerId}
                onChange={(event) => {
                  setProviderId(event.target.value as SearchProviderId);
                  setError(null);
                }}
                disabled={Boolean(provider)}
                className={CONTROL_CLASS}
              >
                {SEARCH_PROVIDERS.map((item) => {
                  const alreadyAdded = !provider && existingProviders.includes(item.value);
                  return (
                    <option key={item.value} value={item.value} disabled={alreadyAdded}>
                      {item.label} · {item.description}
                      {alreadyAdded ? "（已添加）" : ""}
                    </option>
                  );
                })}
              </select>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-fg3">
                {provider ? "提供商创建后不可更改。" : "每家提供商只能添加一个平台资源。"}
              </p>
            </div>
            <div>
              <label
                htmlFor="search-display-name"
                className="mb-1.5 block text-[12px] font-medium text-fg2"
              >
                显示名称
              </label>
              <input
                id="search-display-name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={120}
                placeholder={`例如 ${meta.label}`}
                className={CONTROL_CLASS}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="search-base-url"
              className="mb-1.5 block text-[12px] font-medium text-fg2"
            >
              基础 URL{isSearxng ? "（必填）" : "（可选）"}
            </label>
            <input
              id="search-base-url"
              type="text"
              inputMode="url"
              value={baseUrl}
              onChange={(event) => setBaseUrl(event.target.value)}
              aria-required={isSearxng}
              placeholder={isSearxng ? "https://searx.example.com" : "留空使用官方默认地址"}
              className={CONTROL_CLASS}
            />
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-fg3">
              {isSearxng
                ? "SearXNG 需要填写可访问的自建实例地址，例如 https://searx.example.com。"
                : "留空使用官方默认地址；也可以填写自建或代理地址。"}
            </p>
          </div>

          {isSearxng ? (
            <p className="rounded-[16px] bg-[var(--accent-soft)] px-3.5 py-2.5 text-[12px] leading-relaxed text-fg2">
              SearXNG 不需要 API Key，使用上面的基础 URL 即可。
            </p>
          ) : (
            <div>
              <label
                htmlFor="search-api-key"
                className="mb-1.5 block text-[12px] font-medium text-fg2"
              >
                API Key
              </label>
              <div className="relative">
                <input
                  id="search-api-key"
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  autoComplete="new-password"
                  aria-required={needsApiKey && !apiKeyOptional}
                  placeholder={
                    provider?.api_key_set
                      ? `留空表示不修改（当前 ${provider.api_key_masked}）`
                      : providerId === "firecrawl"
                        ? "留空使用原版免密搜索"
                        : "输入 API Key"
                  }
                  className={`${CONTROL_CLASS} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowKey((visible) => !visible)}
                  aria-label={showKey ? "隐藏密钥" : "显示密钥"}
                  className="pressable absolute top-1/2 right-1 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-fg3 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  {showKey ? (
                    <EyeOff className="size-4" strokeWidth={1.9} aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" strokeWidth={1.9} aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-fg3">
                {provider
                  ? "留空表示不修改；填写新值会替换现有密钥。保存后只显示脱敏结果。"
                  : "密钥只写不读，保存后页面只显示脱敏结果。"}
                {providerId === "firecrawl"
                  ? " Firecrawl 留空时使用原版免密公共搜索，失败会回退 Keenable。"
                  : ""}
              </p>
            </div>
          )}

          <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-[18px] px-4 py-3.5">
            <div>
              <p className="text-[12.5px] font-medium text-fg">平台可用</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-fg3">
                启用后，获得平台搜索授权的用户可以在前台选择它；可同时启用多个。
              </p>
            </div>
            <ToggleSwitch
              label="平台可用"
              ariaLabel="平台可用"
              checked={isActive}
              onChange={setIsActive}
            />
          </div>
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
            {provider ? "保存修改" : "保存搜索资源"}
          </button>
        </footer>
      </form>
    </AdminDialog>
  );
}
