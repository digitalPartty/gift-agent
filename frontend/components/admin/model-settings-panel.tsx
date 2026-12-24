"use client";

import { useCallback, useState, type FormEvent } from "react";
import {
  Bot,
  Check,
  Eye,
  EyeOff,
  LoaderCircle,
  Pencil,
  Plus,
  PowerOff,
  RefreshCw,
  Search,
  Trash2,
  TriangleAlert,
  X,
  Zap,
} from "lucide-react";
import { AdminDialog } from "@/components/admin/admin-dialog";
import { isUnauthorized } from "@/components/admin/admin-shared";
import { useAdminPage } from "@/hooks/use-admin-page";
import {
  activateAdminLlmProvider,
  createAdminLlmProvider,
  deleteAdminLlmProvider,
  describeError,
  getAdminLlmStatus,
  listAdminLlmProviders,
  probeAdminLlmModels,
  updateAdminLlmProvider,
} from "@/lib/api";
import type { LlmModelOption, LlmProvider } from "@/types/api";

const CONTROL_CLASS =
  "min-h-11 w-full rounded-[14px] border border-[var(--glass-border)] bg-[var(--glass-strong)] px-3.5 text-[13.5px] text-fg outline-none placeholder:text-fg3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60";

const PRESETS: {
  value: string;
  label: string;
  providerId: string;
  displayName: string;
  baseUrl: string;
  models: string[];
  defaultModel: string;
}[] = [
  {
    value: "custom",
    label: "自定义模型 API",
    providerId: "",
    displayName: "",
    baseUrl: "",
    models: [],
    defaultModel: "",
  },
  {
    value: "deepseek",
    label: "第三方模型提供商 · DeepSeek",
    providerId: "deepseek",
    displayName: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    models: ["deepseek-chat", "deepseek-reasoner"],
    defaultModel: "deepseek-chat",
  },
  {
    value: "openai",
    label: "第三方模型提供商 · OpenAI",
    providerId: "openai",
    displayName: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    models: ["gpt-4.1-mini", "gpt-4.1"],
    defaultModel: "gpt-4.1-mini",
  },
  {
    value: "moonshot",
    label: "第三方模型提供商 · Kimi（Moonshot）",
    providerId: "moonshot",
    displayName: "Kimi",
    baseUrl: "https://api.moonshot.cn/v1",
    models: ["moonshot-v1-8k"],
    defaultModel: "moonshot-v1-8k",
  },
  {
    value: "zai",
    label: "第三方模型提供商 · 智谱 GLM",
    providerId: "zai",
    displayName: "智谱 GLM",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    models: ["glm-4-flash"],
    defaultModel: "glm-4-flash",
  },
];

function toOptions(ids: string[]): LlmModelOption[] {
  return ids.map((id) => ({ id, display_name: null }));
}

interface ModelSettingsPanelProps {
  token: string;
  onUnauthorized: () => void;
}

export function ModelSettingsPanel({ token, onUnauthorized }: ModelSettingsPanelProps) {
  const load = useCallback(async (authToken: string) => {
    const [providerList, llmStatus] = await Promise.all([
      listAdminLlmProviders(authToken),
      getAdminLlmStatus(authToken),
    ]);
    return { providers: providerList.items, status: llmStatus };
  }, []);
  const { data, loading, error, reload } = useAdminPage({ token, load, onUnauthorized });
  const providers = data?.providers ?? [];
  const status = data?.status ?? null;
  const [dialogState, setDialogState] = useState<{ provider: LlmProvider | null } | undefined>(
    undefined,
  );
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const toggleActive = async (provider: LlmProvider) => {
    if (pendingId) return;
    const nextActive = !provider.is_active;
    setPendingId(provider.id);
    setActionError(null);
    try {
      if (nextActive) {
        await activateAdminLlmProvider(token, provider.id);
      } else {
        await updateAdminLlmProvider(token, provider.id, { is_active: false });
      }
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

  const remove = async (provider: LlmProvider) => {
    if (pendingId) return;
    if (!window.confirm(`删除模型提供商「${provider.display_name}」？此操作不可撤销。`)) return;
    setPendingId(provider.id);
    setActionError(null);
    try {
      await deleteAdminLlmProvider(token, provider.id);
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
    <section aria-labelledby="models-heading">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-accent">模型</p>
          <h1
            id="models-heading"
            className="mt-1.5 text-[28px] leading-tight font-semibold tracking-[-0.04em] text-fg sm:text-[34px]"
          >
            模型设置
          </h1>
          <p className="mt-2 max-w-[680px] text-[13px] leading-relaxed text-fg2">
            添加 OpenAI 兼容的模型提供商，并设置哪些模型平台可用。可同时启用多个，
            获得平台模型授权的用户可以在前台选用；模型只从预组装提示词里的候选清单中选礼物，
            不自由生成商品。保存后下一次请求立即生效，无需重启。
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDialogState({ provider: null })}
          className="pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent-fill px-4 text-[13px] font-semibold text-white hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <Plus className="size-4" strokeWidth={2.2} aria-hidden="true" />
          添加模型提供商
        </button>
      </header>

      <div className="glass-card mt-5 flex flex-col gap-3 rounded-[20px] px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className={
              status?.enabled
                ? "flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--green-soft)] text-green"
                : "flex size-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--warn-soft)] text-warn"
            }
            aria-hidden="true"
          >
            <Bot className="size-4" strokeWidth={1.9} />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-fg">
              {status?.enabled ? "平台模型服务可用" : "尚未配置平台可用模型"}
            </p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-fg3">
              {status?.enabled
                ? `${status.display_name ?? status.provider_id ?? "已配置"} · ${
                    status.model ?? ""
                  }${status.source === "environment" ? "（来自 .env 后备配置）" : "（平台可用模型之一）"}`
                : "添加模型提供商并设为平台可用后，获得授权的用户即可选用；可同时启用多个。"}
            </p>
          </div>
        </div>
        {status?.enabled && status.source === "environment" && (
          <span className="inline-flex shrink-0 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-accent">
            .env 后备
          </span>
        )}
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-4 flex items-center justify-between gap-3 rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-2.5 text-[12.5px] text-warn"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={reload}
            className="pressable inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            刷新
          </button>
        </div>
      )}

      {error ? (
        <div
          role="alert"
          className="mt-5 flex flex-col gap-3 rounded-[18px] bg-[var(--warn-soft)] px-4 py-3 text-[13px] leading-relaxed text-warn sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="flex items-start gap-2">
            <TriangleAlert
              className="mt-0.5 size-4 shrink-0"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <span>模型设置加载失败：{error}</span>
          </p>
          <button
            type="button"
            onClick={reload}
            className="pressable inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-[var(--glass-strong)] px-4 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <RefreshCw className="size-3.5" strokeWidth={2} aria-hidden="true" />
            重试
          </button>
        </div>
      ) : loading ? (
        <p role="status" className="mt-5 flex items-center gap-2 text-[13px] font-medium text-fg3">
          <LoaderCircle
            className="size-4 animate-spin text-accent motion-reduce:animate-none"
            strokeWidth={2}
            aria-hidden="true"
          />
          正在加载模型设置…
        </p>
      ) : providers.length === 0 ? (
        <div className="glass-card mt-5 rounded-[20px] px-5 py-8 text-center">
          <p className="text-[15px] font-semibold tracking-[-0.01em] text-fg">还没有模型提供商</p>
          <p className="mx-auto mt-1.5 max-w-[460px] text-[13px] leading-relaxed text-fg3">
            点右上角「添加模型提供商」，选第三方预设或自定义模型
            API。添加后可设为平台可用，支持同时启用多个。
          </p>
        </div>
      ) : (
        <div className="mt-5 grid gap-3 lg:grid-cols-2">
          {providers.map((provider) => (
            <article key={provider.id} className="glass-card rounded-[22px] p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-fg3">{provider.provider_id}</p>
                  <h2 className="mt-0.5 truncate text-[18px] font-semibold tracking-[-0.02em] text-fg">
                    {provider.display_name}
                  </h2>
                </div>
                <span
                  className={
                    provider.is_active
                      ? "inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--green-soft)] px-2.5 py-1 text-[11px] font-semibold text-green"
                      : "glass-pill inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-fg2"
                  }
                >
                  {provider.is_active ? (
                    <Check className="size-3.5" strokeWidth={2.2} aria-hidden="true" />
                  ) : (
                    <PowerOff className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                  )}
                  {provider.is_active ? "平台可用" : "平台停用"}
                </span>
              </div>

              <dl className="mt-3 space-y-1.5 text-[12px] leading-relaxed">
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-fg3">基础 URL</dt>
                  <dd className="min-w-0 truncate text-fg2">{provider.base_url}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-fg3">API 协议</dt>
                  <dd className="text-fg2">OpenAI Chat Completions</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-fg3">API 密钥</dt>
                  <dd className="text-fg2">
                    {provider.api_key_set ? provider.api_key_masked : "未设置"}
                  </dd>
                </div>
                <div className="flex gap-2">
                  <dt className="w-20 shrink-0 text-fg3">默认模型</dt>
                  <dd className="text-fg2">{provider.default_model}</dd>
                </div>
                {provider.extract_model && (
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-fg3">抽取模型</dt>
                    <dd className="text-fg2">{provider.extract_model}</dd>
                  </div>
                )}
              </dl>

              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="模型列表">
                {provider.models.map((model) => (
                  <li
                    key={model.id}
                    className="rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-accent"
                  >
                    {model.id}
                  </li>
                ))}
              </ul>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggleActive(provider)}
                  disabled={pendingId === provider.id}
                  aria-label={
                    provider.is_active
                      ? `停用平台 ${provider.display_name}`
                      : `设为平台可用 ${provider.display_name}`
                  }
                  className={
                    provider.is_active
                      ? "pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-warn focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                      : "pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                  }
                >
                  {pendingId === provider.id ? (
                    <LoaderCircle
                      className="size-3.5 animate-spin motion-reduce:animate-none"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : provider.is_active ? (
                    <PowerOff className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                  ) : (
                    <Zap className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                  )}
                  {provider.is_active ? "停用平台" : "设为平台可用"}
                </button>
                <button
                  type="button"
                  onClick={() => setDialogState({ provider })}
                  aria-label={`编辑 ${provider.display_name}`}
                  className="pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <Pencil className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                  编辑
                </button>
                <button
                  type="button"
                  onClick={() => void remove(provider)}
                  disabled={pendingId === provider.id}
                  aria-label={`删除 ${provider.display_name}`}
                  className="pressable glass-pill inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-medium text-fg2 hover:text-warn focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden="true" />
                  删除
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {dialogState && (
        <LlmProviderDialog
          key={dialogState.provider?.id ?? "new"}
          token={token}
          provider={dialogState.provider}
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

interface LlmProviderDialogProps {
  token: string;
  provider: LlmProvider | null;
  onClose: () => void;
  onUnauthorized: () => void;
  onSaved: () => void;
}

function LlmProviderDialog({
  token,
  provider,
  onClose,
  onUnauthorized,
  onSaved,
}: LlmProviderDialogProps) {
  const [preset, setPreset] = useState("custom");
  const [providerId, setProviderId] = useState(provider?.provider_id ?? "");
  const [displayName, setDisplayName] = useState(provider?.display_name ?? "");
  const [baseUrl, setBaseUrl] = useState(provider?.base_url ?? "");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [replaceKey, setReplaceKey] = useState(!provider?.api_key_set);
  const [models, setModels] = useState<LlmModelOption[]>(
    provider?.models.map((model) => ({ ...model })) ?? [],
  );
  const [modelInput, setModelInput] = useState("");
  const [defaultModel, setDefaultModel] = useState(provider?.default_model ?? "");
  const [extractModel, setExtractModel] = useState(provider?.extract_model ?? "");
  const [probeItems, setProbeItems] = useState<LlmModelOption[] | null>(null);
  const [probeQuery, setProbeQuery] = useState("");
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const addModel = (rawId: string) => {
    const id = rawId.trim();
    if (!id) return;
    if (models.some((model) => model.id === id)) return;
    setModels([...models, { id, display_name: null }]);
    if (!defaultModel) setDefaultModel(id);
  };

  const removeModel = (id: string) => {
    const remaining = models.filter((model) => model.id !== id);
    setModels(remaining);
    if (defaultModel === id) setDefaultModel(remaining[0]?.id ?? "");
    if (extractModel === id) setExtractModel("");
  };

  const applyPreset = (value: string) => {
    setPreset(value);
    const match = PRESETS.find((item) => item.value === value);
    if (!match || value === "custom") return;
    setProviderId(match.providerId);
    setDisplayName(match.displayName);
    setBaseUrl(match.baseUrl);
    setModels(toOptions(match.models));
    setDefaultModel(match.defaultModel);
    setExtractModel("");
    setProbeItems(null);
  };

  const runProbe = async () => {
    if (!baseUrl.trim()) {
      setProbeError("请先填写基础 URL。");
      return;
    }
    if (replaceKey && !apiKey.trim()) {
      setProbeError("请先填写 API 密钥。");
      return;
    }
    setProbing(true);
    setProbeError(null);
    try {
      const response = await probeAdminLlmModels(token, {
        base_url: baseUrl.trim(),
        ...(apiKey.trim() ? { api_key: apiKey.trim() } : {}),
        ...(provider ? { provider_id: provider.id } : {}),
      });
      setProbeItems(response.items);
      setProbeQuery("");
    } catch (probeFailure) {
      setProbeItems(null);
      if (isUnauthorized(probeFailure)) {
        onUnauthorized();
        return;
      }
      setProbeError(describeError(probeFailure));
    } finally {
      setProbing(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!displayName.trim()) return setError("请填写显示名称。");
    if (!provider && !providerId.trim()) return setError("请填写 Provider ID。");
    if (!baseUrl.trim()) return setError("请填写基础 URL。");
    if (models.length === 0) return setError("至少添加一个模型。");
    if (!defaultModel) return setError("请选择默认模型。");
    if ((!provider || replaceKey) && !apiKey.trim()) return setError("请填写 API 密钥。");

    const nextModels = models.map((model) => ({
      id: model.id,
      display_name: model.display_name ?? null,
    }));
    setSaving(true);
    setError(null);
    try {
      if (provider) {
        await updateAdminLlmProvider(token, provider.id, {
          display_name: displayName.trim(),
          base_url: baseUrl.trim(),
          models: nextModels,
          default_model: defaultModel,
          extract_model: extractModel || null,
          ...(replaceKey ? { api_key: apiKey.trim() } : {}),
        });
      } else {
        const created = await createAdminLlmProvider(token, {
          provider_id: providerId.trim(),
          display_name: displayName.trim(),
          base_url: baseUrl.trim(),
          api_protocol: "openai-completions",
          api_key: apiKey.trim(),
          models: nextModels,
          default_model: defaultModel,
          extract_model: extractModel || null,
        });
        if (!created.is_active) await activateAdminLlmProvider(token, created.id);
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

  const visibleProbeItems =
    probeItems?.filter((item) => {
      const haystack = `${item.id} ${item.display_name ?? ""}`.toLowerCase();
      return haystack.includes(probeQuery.trim().toLowerCase());
    }) ?? [];

  return (
    <AdminDialog onClose={onClose} closeDisabled={saving} labelledBy="llm-provider-dialog-title">
      <form className="flex flex-col" onSubmit={(event) => void submit(event)}>
        <header className="flex items-start justify-between gap-4 border-b border-[var(--glass-border)] px-5 py-5 sm:px-7">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-accent">模型</p>
            <h2
              id="llm-provider-dialog-title"
              className="mt-1 text-[24px] font-semibold tracking-[-0.03em]"
            >
              {provider ? "编辑模型提供商" : "添加模型提供商"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="关闭模型提供商编辑"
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

          {!provider && (
            <div>
              <label
                htmlFor="llm-provider-preset"
                className="mb-1.5 block text-[12px] font-medium text-fg2"
              >
                添加方式
              </label>
              <select
                id="llm-provider-preset"
                value={preset}
                onChange={(event) => applyPreset(event.target.value)}
                className={CONTROL_CLASS}
              >
                {PRESETS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-fg3">
                可以选第三方模型提供商预设，也可以使用自定义模型 API（中转站、公司网关、自建服务）。
              </p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-[1fr_1fr]">
            <div>
              <label
                htmlFor="llm-provider-id"
                className="mb-1.5 block text-[12px] font-medium text-fg2"
              >
                Provider ID
              </label>
              <input
                id="llm-provider-id"
                value={providerId}
                onChange={(event) => setProviderId(event.target.value)}
                disabled={Boolean(provider)}
                required
                maxLength={64}
                placeholder="例如 deepseek 或 my-gateway"
                className={CONTROL_CLASS}
              />
              <p className="mt-1 text-[11px] text-fg3">小写字母、数字、- 和 _；创建后不可修改。</p>
            </div>
            <div>
              <label
                htmlFor="llm-display-name"
                className="mb-1.5 block text-[12px] font-medium text-fg2"
              >
                显示名称
              </label>
              <input
                id="llm-display-name"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                required
                maxLength={120}
                placeholder="例如 DeepSeek"
                className={CONTROL_CLASS}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_190px]">
            <div>
              <label
                htmlFor="llm-base-url"
                className="mb-1.5 block text-[12px] font-medium text-fg2"
              >
                基础 URL
              </label>
              <input
                id="llm-base-url"
                type="url"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                required
                placeholder="https://api.deepseek.com/v1"
                className={CONTROL_CLASS}
              />
            </div>
            <div>
              <label
                htmlFor="llm-api-protocol"
                className="mb-1.5 block text-[12px] font-medium text-fg2"
              >
                API 协议
              </label>
              <select
                id="llm-api-protocol"
                value="openai-completions"
                disabled
                className={CONTROL_CLASS}
              >
                <option value="openai-completions">OpenAI Chat Completions</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="llm-api-key" className="mb-1.5 block text-[12px] font-medium text-fg2">
              API 密钥
            </label>
            {provider?.api_key_set && !replaceKey ? (
              <div className="flex flex-wrap items-center gap-2">
                <p className="glass-pill min-h-11 flex-1 rounded-[14px] px-3.5 py-2.5 text-[13.5px] font-medium text-fg2">
                  {provider.api_key_masked}
                </p>
                <button
                  type="button"
                  onClick={() => setReplaceKey(true)}
                  className="pressable glass-pill inline-flex min-h-11 items-center rounded-full px-4 text-[12.5px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  更换 API 密钥
                </button>
              </div>
            ) : (
              <div className="relative">
                <input
                  id="llm-api-key"
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(event) => setApiKey(event.target.value)}
                  required={!provider || replaceKey}
                  autoComplete="new-password"
                  placeholder="输入 API 密钥"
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
            )}
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-fg3">
              密钥只写：保存后页面只拿到脱敏预览，不会返回明文。
              {provider ? "点击「更换 API 密钥」可填写新值替换。" : ""}
            </p>
          </div>

          <fieldset className="glass-card rounded-[18px] px-4 py-4">
            <legend className="px-1 text-[12px] font-medium text-fg2">模型</legend>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label htmlFor="llm-model-input" className="sr-only">
                手动添加模型 ID
              </label>
              <input
                id="llm-model-input"
                value={modelInput}
                onChange={(event) => setModelInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addModel(modelInput);
                    setModelInput("");
                  }
                }}
                placeholder="手动填写模型 ID，例如 deepseek-chat"
                className={CONTROL_CLASS}
              />
              <button
                type="button"
                onClick={() => {
                  addModel(modelInput);
                  setModelInput("");
                }}
                className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <Plus className="size-3.5" strokeWidth={2} aria-hidden="true" />
                添加模型
              </button>
              <button
                type="button"
                onClick={() => void runProbe()}
                disabled={probing}
                className="pressable glass-pill inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-medium text-fg2 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
              >
                {probing ? (
                  <LoaderCircle
                    className="size-3.5 animate-spin motion-reduce:animate-none"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : (
                  <RefreshCw className="size-3.5" strokeWidth={2} aria-hidden="true" />
                )}
                {probing ? "正在获取…" : "获取可用模型"}
              </button>
            </div>

            {probeError && (
              <p role="alert" className="mt-2 text-[12px] leading-relaxed text-warn">
                {probeError}
              </p>
            )}

            {probeItems && (
              <div className="mt-3 rounded-[14px] border border-[var(--glass-border)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] font-medium text-fg2">
                    可用模型（已选 {models.length} 个）
                  </p>
                  <button
                    type="button"
                    onClick={() => setProbeItems(null)}
                    className="pressable inline-flex min-h-11 items-center rounded-full px-2 text-[11.5px] font-medium text-fg3 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    收起
                  </button>
                </div>
                <div className="relative mt-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-fg3"
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                  <label htmlFor="llm-probe-search" className="sr-only">
                    搜索可用模型
                  </label>
                  <input
                    id="llm-probe-search"
                    value={probeQuery}
                    onChange={(event) => setProbeQuery(event.target.value)}
                    placeholder="搜索可用模型"
                    className={`${CONTROL_CLASS} pl-9`}
                  />
                </div>
                {visibleProbeItems.length === 0 ? (
                  <p className="mt-2 text-[12px] text-fg3">没有匹配的模型。</p>
                ) : (
                  <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto">
                    {visibleProbeItems.map((item) => {
                      const checked = models.some((model) => model.id === item.id);
                      return (
                        <li key={item.id}>
                          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[12px] px-2 text-[13px] text-fg2 hover:bg-[var(--glass-strong)]">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                if (checked) removeModel(item.id);
                                else addModel(item.id);
                              }}
                              className="size-4 accent-[var(--accent-fill)]"
                            />
                            <span>{item.id}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {models.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="已添加的模型">
                {models.map((model) => (
                  <li
                    key={model.id}
                    className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-medium text-accent"
                  >
                    {model.id}
                    <button
                      type="button"
                      onClick={() => removeModel(model.id)}
                      aria-label={`移除模型 ${model.id}`}
                      className="pressable inline-flex size-5 items-center justify-center rounded-full text-accent hover:bg-[var(--glass-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      <X className="size-3" strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="llm-default-model"
                  className="mb-1.5 block text-[12px] font-medium text-fg2"
                >
                  默认模型
                </label>
                <select
                  id="llm-default-model"
                  value={defaultModel}
                  onChange={(event) => setDefaultModel(event.target.value)}
                  disabled={models.length === 0}
                  className={CONTROL_CLASS}
                >
                  {models.length === 0 && <option value="">先添加模型</option>}
                  {models.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.id}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="llm-extract-model"
                  className="mb-1.5 block text-[12px] font-medium text-fg2"
                >
                  抽取 / 追问模型（可选）
                </label>
                <select
                  id="llm-extract-model"
                  value={extractModel}
                  onChange={(event) => setExtractModel(event.target.value)}
                  disabled={models.length === 0}
                  className={CONTROL_CLASS}
                >
                  <option value="">同默认模型</option>
                  {models.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.id}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>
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
            {provider ? "保存修改" : "保存模型提供商"}
          </button>
        </footer>
      </form>
    </AdminDialog>
  );
}
