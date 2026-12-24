"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Check,
  CheckCircle2,
  CircleAlert,
  Cpu,
  Info,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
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
} from "@/components/account/account-ui";
import {
  activateLlmConfig,
  activatePlatformLlm,
  activatePlatformSearch,
  activateSearchConfig,
  createLlmConfig,
  createSearchConfig,
  deleteLlmConfig,
  deleteSearchConfig,
  describeError,
  getMyResources,
  updateLlmConfig,
  updateSearchConfig,
} from "@/lib/api";
import { SEARCH_PROVIDERS } from "@/lib/search-providers";
import { cn } from "@/lib/utils";
import type {
  ReadinessItem,
  SearchProviderName,
  UserLlmConfig,
  UserLlmConfigUpdate,
  UserResources,
  UserSearchConfig,
  UserSearchConfigUpdate,
} from "@/types/api";

function searchProviderLabel(value: string): string {
  return SEARCH_PROVIDERS.find((provider) => provider.value === value)?.label ?? value;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

interface LlmFormState {
  mode: "create" | "edit";
  id?: string;
  display_name: string;
  base_url: string;
  api_key: string;
  model: string;
  extract_model: string;
}

interface SearchFormState {
  mode: "create" | "edit";
  id?: string;
  provider: SearchProviderName;
  display_name: string;
  api_key: string;
  base_url: string;
}

type Feedback = { tone: "success" | "error" | "info"; text: string } | null;

export function AccountResources() {
  const [resources, setResources] = useState<UserResources | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);

  const [llmForm, setLlmForm] = useState<LlmFormState | null>(null);
  const [llmErrors, setLlmErrors] = useState<Record<string, string>>({});
  const [llmFormMessage, setLlmFormMessage] = useState("");

  const [searchForm, setSearchForm] = useState<SearchFormState | null>(null);
  const [searchErrors, setSearchErrors] = useState<Record<string, string>>({});
  const [searchFormMessage, setSearchFormMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await getMyResources();
        if (active) setResources(data);
      } catch (caught) {
        if (active) setLoadError(describeError(caught));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const reloadResources = useCallback(async () => {
    try {
      const data = await getMyResources();
      setResources(data);
      setLoadError("");
      return true;
    } catch (caught) {
      setFeedback({
        tone: "error",
        text: `操作已提交，但刷新配置状态失败：${describeError(caught)}`,
      });
      return false;
    }
  }, []);

  const perform = useCallback(
    async (key: string, action: () => Promise<void>, successText: string) => {
      setBusy(key);
      setFeedback(null);
      try {
        await action();
        const refreshed = await reloadResources();
        if (refreshed) setFeedback({ tone: "success", text: successText });
      } catch (caught) {
        setFeedback({ tone: "error", text: describeError(caught) });
      } finally {
        setBusy(null);
      }
    },
    [reloadResources],
  );

  const openCreateLlm = () => {
    setLlmErrors({});
    setLlmFormMessage("");
    setLlmForm({
      mode: "create",
      display_name: "",
      base_url: "",
      api_key: "",
      model: "",
      extract_model: "",
    });
  };

  const openEditLlm = (config: UserLlmConfig) => {
    setLlmErrors({});
    setLlmFormMessage("");
    setLlmForm({
      mode: "edit",
      id: config.id,
      display_name: config.display_name,
      base_url: config.base_url,
      api_key: "",
      model: config.model,
      extract_model: config.extract_model ?? "",
    });
  };

  const openCreateSearch = () => {
    setSearchErrors({});
    setSearchFormMessage("");
    setSearchForm({
      mode: "create",
      provider: "firecrawl",
      display_name: "",
      api_key: "",
      base_url: "",
    });
  };

  const openEditSearch = (config: UserSearchConfig) => {
    setSearchErrors({});
    setSearchFormMessage("");
    setSearchForm({
      mode: "edit",
      id: config.id,
      provider: config.provider as SearchProviderName,
      display_name: config.display_name,
      api_key: "",
      base_url: config.base_url ?? "",
    });
  };

  const validateLlm = (form: LlmFormState): Record<string, string> => {
    const next: Record<string, string> = {};
    const displayName = form.display_name.trim();
    const baseUrl = form.base_url.trim();
    const model = form.model.trim();
    if (!displayName) next.display_name = "请输入显示名称";
    else if (displayName.length > 120) next.display_name = "显示名称不能超过 120 个字符";
    if (!baseUrl) next.base_url = "请输入 Base URL";
    else if (!isHttpUrl(baseUrl)) next.base_url = "请输入 http(s) 开头的 Base URL";
    else if (baseUrl.length > 500) next.base_url = "Base URL 不能超过 500 个字符";
    if (form.mode === "create" && !form.api_key.trim()) next.api_key = "请输入 API Key";
    else if (form.api_key.trim().length > 2000) next.api_key = "API Key 过长";
    if (!model) next.model = "请输入模型名";
    else if (model.length > 200) next.model = "模型名不能超过 200 个字符";
    if (form.extract_model.trim().length > 200) next.extract_model = "提取模型不能超过 200 个字符";
    return next;
  };

  const handleSaveLlm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!llmForm || busy) return;
    const nextErrors = validateLlm(llmForm);
    setLlmErrors(nextErrors);
    setLlmFormMessage("");
    if (Object.keys(nextErrors).length > 0) return;

    const base = {
      display_name: llmForm.display_name.trim(),
      base_url: llmForm.base_url.trim(),
      model: llmForm.model.trim(),
      extract_model: llmForm.extract_model.trim() || null,
    };
    setBusy("llm-save");
    setFeedback(null);
    try {
      if (llmForm.mode === "create") {
        await createLlmConfig({ ...base, api_key: llmForm.api_key.trim() });
      } else {
        if (!llmForm.id) throw new Error("模型配置不存在");
        const payload: UserLlmConfigUpdate = { ...base };
        if (llmForm.api_key.trim()) payload.api_key = llmForm.api_key.trim();
        await updateLlmConfig(llmForm.id, payload);
      }
      setLlmForm(null);
      const refreshed = await reloadResources();
      if (refreshed) {
        setFeedback({
          tone: "success",
          text: llmForm.mode === "create" ? "模型配置已添加。" : "模型配置已更新。",
        });
      }
    } catch (caught) {
      setLlmFormMessage(describeError(caught));
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteLlm = (config: UserLlmConfig) => {
    if (busy) return;
    if (!window.confirm(`确定删除模型配置「${config.display_name}」吗？`)) return;
    void perform(`llm-delete-${config.id}`, () => deleteLlmConfig(config.id), "模型配置已删除。");
  };

  const handleSaveSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!searchForm || busy) return;
    const original =
      searchForm.mode === "edit" && searchForm.id
        ? resources?.search_configs.find((config) => config.id === searchForm.id)
        : undefined;
    const canKeepKey = Boolean(
      searchForm.mode === "edit" &&
      original &&
      original.provider === searchForm.provider &&
      original.api_key_set,
    );

    const nextErrors: Record<string, string> = {};
    const displayName = searchForm.display_name.trim();
    if (!displayName) nextErrors.display_name = "请输入显示名称";
    else if (displayName.length > 120) nextErrors.display_name = "显示名称不能超过 120 个字符";
    if (searchForm.provider === "searxng") {
      const baseUrl = searchForm.base_url.trim();
      if (!baseUrl) nextErrors.base_url = "请输入 SearXNG 服务地址";
      else if (!isHttpUrl(baseUrl)) nextErrors.base_url = "请输入 http(s) 开头的服务地址";
      else if (baseUrl.length > 500) nextErrors.base_url = "服务地址不能超过 500 个字符";
    } else if (searchForm.provider !== "firecrawl" && !canKeepKey && !searchForm.api_key.trim()) {
      nextErrors.api_key = "请输入 API Key";
    }
    setSearchErrors(nextErrors);
    setSearchFormMessage("");
    if (Object.keys(nextErrors).length > 0) return;

    const base = {
      provider: searchForm.provider,
      display_name: displayName,
      base_url: searchForm.provider === "searxng" ? searchForm.base_url.trim() : null,
    };
    setBusy("search-save");
    setFeedback(null);
    try {
      if (searchForm.mode === "create") {
        await createSearchConfig({
          ...base,
          api_key: searchForm.provider === "searxng" ? "" : searchForm.api_key.trim(),
        });
      } else {
        if (!searchForm.id) throw new Error("搜索配置不存在");
        const payload: UserSearchConfigUpdate = { ...base };
        if (searchForm.provider === "searxng") payload.api_key = "";
        else if (searchForm.api_key.trim()) payload.api_key = searchForm.api_key.trim();
        await updateSearchConfig(searchForm.id, payload);
      }
      setSearchForm(null);
      const refreshed = await reloadResources();
      if (refreshed) {
        setFeedback({
          tone: "success",
          text: searchForm.mode === "create" ? "搜索配置已添加。" : "搜索配置已更新。",
        });
      }
    } catch (caught) {
      setSearchFormMessage(describeError(caught));
    } finally {
      setBusy(null);
    }
  };

  const handleDeleteSearch = (config: UserSearchConfig) => {
    if (busy) return;
    if (!window.confirm(`确定删除搜索配置「${config.display_name}」吗？`)) return;
    void perform(
      `search-delete-${config.id}`,
      () => deleteSearchConfig(config.id),
      "搜索配置已删除。",
    );
  };

  if (loading) return <LoadingBlock label="正在加载模型与搜索配置…" />;

  if (loadError || !resources) {
    return (
      <ErrorBlock
        message={loadError || "无法读取模型与搜索配置。"}
        onRetry={() => {
          setLoading(true);
          setLoadError("");
          setReloadKey((key) => key + 1);
        }}
      />
    );
  }

  const readiness = resources.readiness;
  const llmReady = readiness.llm.ready;
  const searchReady = readiness.search.ready;
  const chatReady = readiness.chat_ready;
  const recommendationReady = readiness.recommendation_ready;
  const editingLlm =
    llmForm?.mode === "edit"
      ? resources.llm_configs.find((config) => config.id === llmForm.id)
      : undefined;
  const editingSearch =
    searchForm?.mode === "edit"
      ? resources.search_configs.find((config) => config.id === searchForm.id)
      : undefined;
  const canKeepSearchKey = Boolean(
    editingSearch && searchForm?.provider === editingSearch.provider && editingSearch.api_key_set,
  );
  const savingLlm = busy === "llm-save";
  const savingSearch = busy === "search-save";

  return (
    <div>
      <SectionHeading
        title="模型与搜索"
        description="聊天需要可用模型；生成推荐还需要可用搜索。可以使用自己的配置，也可以使用管理员授权的平台资源。"
      />

      {feedback && (
        <FormMessage
          tone={feedback.tone}
          className={cn(
            "mt-4 rounded-[16px] px-3.5 py-2.5",
            feedback.tone === "error" && "bg-[var(--warn-soft)]",
            feedback.tone === "success" && "bg-[var(--green-soft)]",
            feedback.tone === "info" && "bg-[var(--accent-soft)]",
          )}
        >
          {feedback.text}
        </FormMessage>
      )}

      <section
        className="glass-card mt-4 rounded-[22px] p-4 sm:p-5"
        aria-labelledby="readiness-heading"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2
              id="readiness-heading"
              className="text-[17px] font-semibold tracking-[-0.01em] text-fg"
            >
              当前就绪状态
            </h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-fg2">
              聊天需要模型，生成推荐还需要搜索。当前选中的资源失败时会直接报错，不会自动切换。
            </p>
          </div>
          <span
            className={cn(
              "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold",
              recommendationReady
                ? "bg-[var(--green-soft)] text-green"
                : "bg-[var(--warn-soft)] text-warn",
            )}
          >
            {recommendationReady ? (
              <CheckCircle2 className="size-4" strokeWidth={2} aria-hidden="true" />
            ) : (
              <CircleAlert className="size-4" strokeWidth={2} aria-hidden="true" />
            )}
            {recommendationReady
              ? "聊天与推荐均已就绪"
              : chatReady
                ? "可以聊天，推荐还缺配置"
                : "还不能开始聊天"}
          </span>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <ReadinessRow icon={Cpu} title="模型" item={readiness.llm} requiredFor="聊天与推荐" />
          <ReadinessRow icon={Search} title="搜索" item={readiness.search} requiredFor="生成推荐" />
        </div>

        {(!llmReady || !searchReady) && (
          <div className="mt-4 rounded-[18px] bg-[var(--warn-soft)] px-3.5 py-3 text-[12.5px] leading-relaxed text-warn">
            <p className="font-semibold">还差一点配置</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {!llmReady && (
                <li>模型未就绪：在「我的模型配置」添加一个，或使用已授权的平台模型。</li>
              )}
              {!searchReady && (
                <li>搜索未就绪：在「我的搜索配置」添加一个，或使用已授权的平台搜索。</li>
              )}
            </ul>
          </div>
        )}
      </section>

      <section id="llm-configs" className="mt-7 scroll-mt-4" aria-labelledby="llm-heading">
        <SectionHeading
          id="llm-heading"
          title="我的模型配置"
          description="只支持 OpenAI 兼容接口。API Key 仅加密保存，之后只显示脱敏结果。"
          action={
            <button
              type="button"
              onClick={openCreateLlm}
              disabled={busy !== null}
              className={secondaryButtonClass}
            >
              <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
              新增模型
            </button>
          }
        />

        {llmForm && (
          <form
            className="glass-card mt-3 rounded-[22px] p-4 sm:p-5"
            noValidate
            onSubmit={handleSaveLlm}
          >
            <div>
              <h3 className="text-[15px] font-semibold text-fg">
                {llmForm.mode === "create" ? "新增模型配置" : "编辑模型配置"}
              </h3>
              <p className="mt-1 text-[12px] leading-relaxed text-fg2">
                {llmForm.mode === "create"
                  ? "保存后可以在列表里设为当前模型。"
                  : "API Key 留空表示沿用已保存的密钥。"}
              </p>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field id="llm-display-name" label="显示名称" error={llmErrors.display_name}>
                <input
                  id="llm-display-name"
                  value={llmForm.display_name}
                  onChange={(event) =>
                    setLlmForm((current) =>
                      current ? { ...current, display_name: event.target.value } : current,
                    )
                  }
                  aria-invalid={Boolean(llmErrors.display_name)}
                  aria-describedby={fieldDescribedBy("llm-display-name", llmErrors.display_name)}
                  placeholder="例如：我的 OpenAI 模型"
                  className={inputClass}
                  disabled={busy !== null}
                />
              </Field>
              <Field id="llm-base-url" label="Base URL" error={llmErrors.base_url}>
                <input
                  id="llm-base-url"
                  type="url"
                  value={llmForm.base_url}
                  onChange={(event) =>
                    setLlmForm((current) =>
                      current ? { ...current, base_url: event.target.value } : current,
                    )
                  }
                  aria-invalid={Boolean(llmErrors.base_url)}
                  aria-describedby={fieldDescribedBy("llm-base-url", llmErrors.base_url)}
                  placeholder="https://api.openai.com/v1"
                  className={inputClass}
                  disabled={busy !== null}
                />
              </Field>
              <Field
                id="llm-api-key"
                label="API Key"
                error={llmErrors.api_key}
                hint={
                  editingLlm
                    ? `已保存：${editingLlm.api_key_masked || "••••••••"}。留空表示不修改。`
                    : "仅加密保存，之后只显示脱敏结果。"
                }
              >
                <input
                  id="llm-api-key"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={llmForm.api_key}
                  onChange={(event) =>
                    setLlmForm((current) =>
                      current ? { ...current, api_key: event.target.value } : current,
                    )
                  }
                  aria-invalid={Boolean(llmErrors.api_key)}
                  aria-describedby={fieldDescribedBy(
                    "llm-api-key",
                    llmErrors.api_key,
                    editingLlm
                      ? `已保存：${editingLlm.api_key_masked || "••••••••"}。留空表示不修改。`
                      : "仅加密保存，之后只显示脱敏结果。",
                  )}
                  placeholder={editingLlm ? "留空表示不修改" : "输入 API Key"}
                  className={inputClass}
                  disabled={busy !== null}
                />
              </Field>
              <Field id="llm-model" label="模型名" error={llmErrors.model}>
                <input
                  id="llm-model"
                  value={llmForm.model}
                  onChange={(event) =>
                    setLlmForm((current) =>
                      current ? { ...current, model: event.target.value } : current,
                    )
                  }
                  aria-invalid={Boolean(llmErrors.model)}
                  aria-describedby={fieldDescribedBy("llm-model", llmErrors.model)}
                  placeholder="例如：gpt-4o-mini"
                  className={inputClass}
                  disabled={busy !== null}
                />
              </Field>
              <Field
                id="llm-extract-model"
                label="提取模型"
                error={llmErrors.extract_model}
                hint="选填；不填时沿用主模型。"
                optional
                className="sm:col-span-2"
              >
                <input
                  id="llm-extract-model"
                  value={llmForm.extract_model}
                  onChange={(event) =>
                    setLlmForm((current) =>
                      current ? { ...current, extract_model: event.target.value } : current,
                    )
                  }
                  aria-invalid={Boolean(llmErrors.extract_model)}
                  aria-describedby={fieldDescribedBy(
                    "llm-extract-model",
                    llmErrors.extract_model,
                    "选填；不填时沿用主模型。",
                  )}
                  placeholder="例如：gpt-4o-mini"
                  className={inputClass}
                  disabled={busy !== null}
                />
              </Field>
            </div>
            {llmFormMessage && (
              <FormMessage
                tone="error"
                className="mt-4 rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-2.5"
              >
                {llmFormMessage}
              </FormMessage>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="submit" disabled={busy !== null} className={primaryButtonClass}>
                {savingLlm ? (
                  <LoaderCircle
                    className="size-4 animate-spin motion-reduce:animate-none"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : null}
                {savingLlm ? "正在保存…" : "保存模型配置"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLlmForm(null);
                  setLlmErrors({});
                  setLlmFormMessage("");
                }}
                disabled={busy !== null}
                className={secondaryButtonClass}
              >
                取消
              </button>
            </div>
          </form>
        )}

        {resources.llm_configs.length === 0 ? (
          <div className="mt-3">
            <EmptyBlock
              compact
              icon={Cpu}
              title="还没有自有模型配置"
              description="添加 OpenAI 兼容接口的 Base URL、API Key 与模型名，保存后即可设为当前模型。"
              action={
                <button
                  type="button"
                  onClick={openCreateLlm}
                  disabled={busy !== null}
                  className={secondaryButtonClass}
                >
                  <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                  新增模型
                </button>
              }
            />
          </div>
        ) : (
          <ul className="mt-3 grid gap-3">
            {resources.llm_configs.map((config) => {
              const active =
                resources.active_llm?.source === "own" && resources.active_llm.id === config.id;
              const activateKey = `llm-activate-${config.id}`;
              const deleteKey = `llm-delete-${config.id}`;
              return (
                <li key={config.id} className="glass-card rounded-[22px] p-4 sm:p-5">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[16px] font-semibold tracking-[-0.01em] break-words text-fg">
                          {config.display_name}
                        </h3>
                        {active && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--green-soft)] px-2.5 py-1 text-[11px] font-semibold text-green">
                            <CheckCircle2 className="size-3.5" strokeWidth={2} aria-hidden="true" />
                            当前使用中
                          </span>
                        )}
                      </div>
                      <dl className="mt-2 grid gap-1.5 text-[12px] sm:grid-cols-2">
                        <div>
                          <dt className="inline text-fg3">模型：</dt>
                          <dd className="inline break-all text-fg2">{config.model}</dd>
                        </div>
                        <div>
                          <dt className="inline text-fg3">API Key：</dt>
                          <dd className="inline text-fg2">{config.api_key_masked || "已保存"}</dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="inline text-fg3">Base URL：</dt>
                          <dd className="inline break-all text-fg2">{config.base_url}</dd>
                        </div>
                        {config.extract_model && (
                          <div className="sm:col-span-2">
                            <dt className="inline text-fg3">提取模型：</dt>
                            <dd className="inline break-all text-fg2">{config.extract_model}</dd>
                          </div>
                        )}
                      </dl>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!active && (
                        <button
                          type="button"
                          onClick={() =>
                            void perform(
                              activateKey,
                              async () => {
                                await activateLlmConfig(config.id);
                              },
                              "已切换到该模型。",
                            )
                          }
                          disabled={busy !== null}
                          className={secondaryButtonClass}
                        >
                          {busy === activateKey ? (
                            <LoaderCircle
                              className="size-4 animate-spin motion-reduce:animate-none"
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          ) : (
                            <Check className="size-4" strokeWidth={2} aria-hidden="true" />
                          )}
                          {busy === activateKey ? "切换中…" : "设为当前"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditLlm(config)}
                        disabled={busy !== null}
                        className={secondaryButtonClass}
                      >
                        <Pencil className="size-4" strokeWidth={1.9} aria-hidden="true" />
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLlm(config)}
                        disabled={busy !== null}
                        className={dangerButtonClass}
                      >
                        <Trash2 className="size-4" strokeWidth={1.9} aria-hidden="true" />
                        {busy === deleteKey ? "删除中…" : "删除"}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section id="search-configs" className="mt-7 scroll-mt-4" aria-labelledby="search-heading">
        <SectionHeading
          id="search-heading"
          title="我的搜索配置"
          description="SearXNG 使用服务地址，其他服务商使用 API Key。支持 Firecrawl、Tavily、Exa、Serper、博查与 SearXNG。"
          action={
            <button
              type="button"
              onClick={openCreateSearch}
              disabled={busy !== null}
              className={secondaryButtonClass}
            >
              <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
              新增搜索
            </button>
          }
        />

        {searchForm && (
          <form
            className="glass-card mt-3 rounded-[22px] p-4 sm:p-5"
            noValidate
            onSubmit={handleSaveSearch}
          >
            <div>
              <h3 className="text-[15px] font-semibold text-fg">
                {searchForm.mode === "create" ? "新增搜索配置" : "编辑搜索配置"}
              </h3>
              <p className="mt-1 text-[12px] leading-relaxed text-fg2">
                {searchForm.mode === "create"
                  ? "保存后可以在列表里设为当前搜索。"
                  : "编辑时 API Key 留空表示沿用已保存的密钥。"}
              </p>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field id="search-provider" label="搜索服务商">
                <select
                  id="search-provider"
                  value={searchForm.provider}
                  onChange={(event) => {
                    const provider = event.target.value as SearchProviderName;
                    setSearchForm((current) => {
                      if (!current || current.provider === provider) return current;
                      return {
                        ...current,
                        provider,
                        api_key: "",
                        base_url:
                          provider === "searxng" && editingSearch?.provider === "searxng"
                            ? (editingSearch.base_url ?? "")
                            : "",
                      };
                    });
                    setSearchErrors({});
                  }}
                  className={inputClass}
                  disabled={busy !== null}
                >
                  {SEARCH_PROVIDERS.map((provider) => (
                    <option key={provider.value} value={provider.value}>
                      {provider.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="search-display-name" label="显示名称" error={searchErrors.display_name}>
                <input
                  id="search-display-name"
                  value={searchForm.display_name}
                  onChange={(event) =>
                    setSearchForm((current) =>
                      current ? { ...current, display_name: event.target.value } : current,
                    )
                  }
                  aria-invalid={Boolean(searchErrors.display_name)}
                  aria-describedby={fieldDescribedBy(
                    "search-display-name",
                    searchErrors.display_name,
                  )}
                  placeholder="例如：我的 Tavily"
                  className={inputClass}
                  disabled={busy !== null}
                />
              </Field>

              {searchForm.provider === "searxng" ? (
                <Field
                  id="search-base-url"
                  label="服务地址"
                  error={searchErrors.base_url}
                  hint="填写 SearXNG 的 http(s) 服务地址。"
                  className="sm:col-span-2"
                >
                  <input
                    id="search-base-url"
                    type="url"
                    value={searchForm.base_url}
                    onChange={(event) =>
                      setSearchForm((current) =>
                        current ? { ...current, base_url: event.target.value } : current,
                      )
                    }
                    aria-invalid={Boolean(searchErrors.base_url)}
                    aria-describedby={fieldDescribedBy(
                      "search-base-url",
                      searchErrors.base_url,
                      "填写 SearXNG 的 http(s) 服务地址。",
                    )}
                    placeholder="https://searx.example.com"
                    className={inputClass}
                    disabled={busy !== null}
                  />
                </Field>
              ) : (
                <Field
                  id="search-api-key"
                  label={searchForm.provider === "firecrawl" ? "API Key（可选）" : "API Key"}
                  error={searchErrors.api_key}
                  hint={
                    canKeepSearchKey
                      ? `已保存：${editingSearch?.api_key_masked || "••••••••"}。留空表示不修改。`
                      : searchForm.provider === "firecrawl"
                        ? "留空使用原版免密搜索（Firecrawl 公共搜索，失败回退 Keenable）；仅加密保存。"
                        : "仅加密保存，之后只显示脱敏结果。"
                  }
                  className="sm:col-span-2"
                >
                  <input
                    id="search-api-key"
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={searchForm.api_key}
                    onChange={(event) =>
                      setSearchForm((current) =>
                        current ? { ...current, api_key: event.target.value } : current,
                      )
                    }
                    aria-invalid={Boolean(searchErrors.api_key)}
                    aria-describedby={fieldDescribedBy(
                      "search-api-key",
                      searchErrors.api_key,
                      canKeepSearchKey
                        ? `已保存：${editingSearch?.api_key_masked || "••••••••"}。留空表示不修改。`
                        : searchForm.provider === "firecrawl"
                          ? "留空使用原版免密搜索（Firecrawl 公共搜索，失败回退 Keenable）；仅加密保存。"
                          : "仅加密保存，之后只显示脱敏结果。",
                    )}
                    placeholder={canKeepSearchKey ? "留空表示不修改" : "输入 API Key"}
                    className={inputClass}
                    disabled={busy !== null}
                  />
                </Field>
              )}
            </div>
            {searchFormMessage && (
              <FormMessage
                tone="error"
                className="mt-4 rounded-[16px] bg-[var(--warn-soft)] px-3.5 py-2.5"
              >
                {searchFormMessage}
              </FormMessage>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="submit" disabled={busy !== null} className={primaryButtonClass}>
                {savingSearch ? (
                  <LoaderCircle
                    className="size-4 animate-spin motion-reduce:animate-none"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : null}
                {savingSearch ? "正在保存…" : "保存搜索配置"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchForm(null);
                  setSearchErrors({});
                  setSearchFormMessage("");
                }}
                disabled={busy !== null}
                className={secondaryButtonClass}
              >
                取消
              </button>
            </div>
          </form>
        )}

        {resources.search_configs.length === 0 ? (
          <div className="mt-3">
            <EmptyBlock
              compact
              icon={Search}
              title="还没有自有搜索配置"
              description="添加搜索服务后，生成推荐时才能联网查找真实来源。"
              action={
                <button
                  type="button"
                  onClick={openCreateSearch}
                  disabled={busy !== null}
                  className={secondaryButtonClass}
                >
                  <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                  新增搜索
                </button>
              }
            />
          </div>
        ) : (
          <ul className="mt-3 grid gap-3">
            {resources.search_configs.map((config) => {
              const active =
                resources.active_search?.source === "own" &&
                resources.active_search.id === config.id;
              const activateKey = `search-activate-${config.id}`;
              const deleteKey = `search-delete-${config.id}`;
              return (
                <li key={config.id} className="glass-card rounded-[22px] p-4 sm:p-5">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[16px] font-semibold tracking-[-0.01em] break-words text-fg">
                          {config.display_name}
                        </h3>
                        {active && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--green-soft)] px-2.5 py-1 text-[11px] font-semibold text-green">
                            <CheckCircle2 className="size-3.5" strokeWidth={2} aria-hidden="true" />
                            当前使用中
                          </span>
                        )}
                      </div>
                      <dl className="mt-2 grid gap-1.5 text-[12px] sm:grid-cols-2">
                        <div>
                          <dt className="inline text-fg3">服务商：</dt>
                          <dd className="inline text-fg2">
                            {searchProviderLabel(config.provider)}
                          </dd>
                        </div>
                        {config.provider === "searxng" ? (
                          <div className="sm:col-span-2">
                            <dt className="inline text-fg3">服务地址：</dt>
                            <dd className="inline break-all text-fg2">
                              {config.base_url || "未填写"}
                            </dd>
                          </div>
                        ) : (
                          <div>
                            <dt className="inline text-fg3">API Key：</dt>
                            <dd className="inline text-fg2">{config.api_key_masked || "已保存"}</dd>
                          </div>
                        )}
                      </dl>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!active && (
                        <button
                          type="button"
                          onClick={() =>
                            void perform(
                              activateKey,
                              async () => {
                                await activateSearchConfig(config.id);
                              },
                              "已切换到该搜索。",
                            )
                          }
                          disabled={busy !== null}
                          className={secondaryButtonClass}
                        >
                          {busy === activateKey ? (
                            <LoaderCircle
                              className="size-4 animate-spin motion-reduce:animate-none"
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          ) : (
                            <Check className="size-4" strokeWidth={2} aria-hidden="true" />
                          )}
                          {busy === activateKey ? "切换中…" : "设为当前"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditSearch(config)}
                        disabled={busy !== null}
                        className={secondaryButtonClass}
                      >
                        <Pencil className="size-4" strokeWidth={1.9} aria-hidden="true" />
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSearch(config)}
                        disabled={busy !== null}
                        className={dangerButtonClass}
                      >
                        <Trash2 className="size-4" strokeWidth={1.9} aria-hidden="true" />
                        {busy === deleteKey ? "删除中…" : "删除"}
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <PlatformResourceSection
        headingId="platform-llm-heading"
        title="平台模型"
        description="管理员授权后可直接选择平台模型，不需要填写自己的 API Key。"
        enabled={resources.platform_llm_enabled}
        unauthorizedText="尚未获得平台模型授权。请联系管理员开启授权，或先使用上方的自有模型配置。"
        emptyTitle="暂无可用平台模型"
        emptyDescription="管理员已开启授权，但还没有可用的平台模型。"
        items={resources.platform_llms}
        activeId={resources.active_llm?.source === "platform" ? resources.active_llm.id : null}
        busy={busy}
        busyKeyPrefix="platform-llm"
        icon={Cpu}
        label={() => "平台模型"}
        meta={(provider) => (
          <>
            <p className="mt-1 text-[12px] break-all text-fg2">模型：{provider.default_model}</p>
            {provider.extract_model && (
              <p className="mt-1 text-[12px] break-all text-fg2">
                提取模型：{provider.extract_model}
              </p>
            )}
            <p className="mt-1 text-[11px] break-all text-fg3">{provider.base_url}</p>
          </>
        )}
        onActivate={(provider) =>
          void perform(
            `platform-llm-${provider.id}`,
            async () => {
              await activatePlatformLlm(provider.id);
            },
            "已切换到平台模型。",
          )
        }
      />

      <PlatformResourceSection
        headingId="platform-search-heading"
        title="平台搜索"
        description="管理员授权后可直接选择平台搜索资源。"
        enabled={resources.platform_search_enabled}
        unauthorizedText="尚未获得平台搜索授权。请联系管理员开启授权，或先使用上方的自有搜索配置。"
        emptyTitle="暂无可用平台搜索"
        emptyDescription="管理员已开启授权，但还没有可用的平台搜索资源。"
        items={resources.platform_searches}
        activeId={
          resources.active_search?.source === "platform" ? resources.active_search.id : null
        }
        busy={busy}
        busyKeyPrefix="platform-search"
        icon={Search}
        label={(provider) => searchProviderLabel(provider.provider)}
        meta={(provider) =>
          provider.base_url ? (
            <p className="mt-1 text-[11px] break-all text-fg3">{provider.base_url}</p>
          ) : null
        }
        onActivate={(provider) =>
          void perform(
            `platform-search-${provider.id}`,
            async () => {
              await activatePlatformSearch(provider.id);
            },
            "已切换到平台搜索。",
          )
        }
      />
    </div>
  );
}

function PlatformResourceSection<T extends { id: string; display_name: string }>({
  headingId,
  title,
  description,
  enabled,
  unauthorizedText,
  emptyTitle,
  emptyDescription,
  items,
  activeId,
  busy,
  busyKeyPrefix,
  icon: Icon,
  label,
  meta,
  onActivate,
}: {
  headingId: string;
  title: string;
  description: string;
  enabled: boolean;
  unauthorizedText: string;
  emptyTitle: string;
  emptyDescription: string;
  items: T[];
  activeId: string | null;
  busy: string | null;
  busyKeyPrefix: string;
  icon: typeof Cpu;
  label: (item: T) => string;
  meta: (item: T) => ReactNode;
  onActivate: (item: T) => void;
}) {
  return (
    <section className="mt-7" aria-labelledby={headingId}>
      <SectionHeading id={headingId} title={title} description={description} />
      {!enabled ? (
        <div className="glass-card mt-3 flex items-start gap-2.5 rounded-[20px] px-4 py-4 text-[13px] leading-relaxed text-fg2">
          <Info className="mt-0.5 size-4 shrink-0 text-fg3" strokeWidth={1.9} aria-hidden="true" />
          <p>{unauthorizedText}</p>
        </div>
      ) : items.length === 0 ? (
        <div className="mt-3">
          <EmptyBlock compact icon={Icon} title={emptyTitle} description={emptyDescription} />
        </div>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {items.map((item) => {
            const active = activeId === item.id;
            const key = `${busyKeyPrefix}-${item.id}`;
            return (
              <li key={item.id} className="glass-card rounded-[20px] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-fg3">{label(item)}</p>
                    <h3 className="mt-1 text-[15px] font-semibold break-words text-fg">
                      {item.display_name}
                    </h3>
                    {meta(item)}
                  </div>
                  {active ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--green-soft)] px-2.5 py-1 text-[11px] font-semibold text-green">
                      <CheckCircle2 className="size-3.5" strokeWidth={2} aria-hidden="true" />
                      使用中
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onActivate(item)}
                      disabled={busy !== null}
                      className={secondaryButtonClass + " shrink-0"}
                    >
                      {busy === key ? (
                        <LoaderCircle
                          className="size-4 animate-spin motion-reduce:animate-none"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                      ) : (
                        <Check className="size-4" strokeWidth={2} aria-hidden="true" />
                      )}
                      {busy === key ? "切换中…" : "使用"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ReadinessRow({
  icon: Icon,
  title,
  item,
  requiredFor,
}: {
  icon: typeof Cpu;
  title: string;
  item: ReadinessItem;
  requiredFor: string;
}) {
  const ready = item.ready;
  return (
    <div className="flex items-start gap-3 rounded-[18px] bg-[var(--glass-strong)] px-3.5 py-3">
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-[12px]",
          ready ? "bg-[var(--green-soft)] text-green" : "bg-[var(--warn-soft)] text-warn",
        )}
        aria-hidden="true"
      >
        <Icon className="size-[18px]" strokeWidth={1.9} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] font-semibold text-fg">{title}</span>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
              ready ? "bg-[var(--green-soft)] text-green" : "bg-[var(--warn-soft)] text-warn",
            )}
          >
            {ready ? "已就绪" : "未就绪"}
          </span>
          <span className="text-[11px] text-fg3">用于{requiredFor}</span>
        </div>
        <p className="mt-1 text-[12px] leading-relaxed text-fg2">
          {ready
            ? item.label
              ? `当前：${item.label}`
              : "当前配置可用"
            : item.reason || "尚未配置"}
        </p>
      </div>
    </div>
  );
}
