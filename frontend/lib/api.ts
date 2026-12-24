import type {
  AdminRecommendation,
  AdminStats,
  ConversationCreate,
  ConversationDetail,
  ConversationListParams,
  ConversationSummary,
  ConversationUpdate,
  FavoriteCreate,
  FavoriteOut,
  FavoriteTargetType,
  ForgotPasswordResponse,
  Gift,
  GiftInput,
  LlmModelOption,
  LlmProvider,
  LlmProviderCreate,
  LlmProviderList,
  LlmProviderUpdate,
  LlmStatus,
  OkResponse,
  Page,
  Readiness,
  Recipient,
  RecipientInput,
  RecipientUpdate,
  RegisterInput,
  RegisterResponse,
  User,
  UserLlmConfig,
  UserLlmConfigCreate,
  UserLlmConfigUpdate,
  UserResources,
  UserSearchConfig,
  UserSearchConfigCreate,
  UserSearchConfigUpdate,
  UserUpdate,
} from "@/types/api";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");
const ADMIN_TOKEN_KEY = "gift-agent-admin-token";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function readErrorDetail(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail)) {
      const messages = body.detail
        .map((item) => {
          if (typeof item === "object" && item !== null && "msg" in item) {
            const message = (item as { msg?: unknown }).msg;
            return typeof message === "string" ? message : null;
          }
          return null;
        })
        .filter((item): item is string => Boolean(item));
      if (messages.length > 0) return messages.join("；");
    }
  } catch {
    // Fall through to the status-based message.
  }
  return response.statusText || `请求失败（${response.status}）`;
}

export async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (token) headers.set("X-Admin-Token", token);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(apiUrl(path), {
    ...init,
    headers,
    cache: "no-store",
    credentials: "include",
  });
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorDetail(response));
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

export function withQuery(
  path: string,
  params: Record<string, string | number | boolean | null | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

export interface ParsedSseEvent {
  event: string;
  data: unknown;
}

export function parseSseBlock(block: string): ParsedSseEvent | null {
  let event = "message";
  const dataLines: string[] = [];
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) {
      event = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trimStart());
    }
  }
  if (dataLines.length === 0) return null;
  const raw = dataLines.join("\n");
  try {
    return { event, data: JSON.parse(raw) as unknown };
  } catch {
    return { event, data: raw };
  }
}

export async function* readSseStream(response: Response): AsyncGenerator<ParsedSseEvent> {
  if (!response.body) {
    throw new ApiError(response.status, "服务没有返回流式内容");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (value) {
      buffer = (buffer + decoder.decode(value, { stream: true })).replace(/\r\n/g, "\n");
      let boundary = buffer.indexOf("\n\n");
      while (boundary >= 0) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const parsed = parseSseBlock(block);
        if (parsed) yield parsed;
        boundary = buffer.indexOf("\n\n");
      }
    }
    if (done) break;
  }
  buffer += decoder.decode();
  if (buffer.trim()) {
    const parsed = parseSseBlock(buffer);
    if (parsed) yield parsed;
  }
}

export async function createConversation(
  input: ConversationCreate = {},
): Promise<ConversationDetail> {
  return requestJson<ConversationDetail>("/api/conversations", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function listConversations(
  limit = 20,
  offset = 0,
  filters: Pick<ConversationListParams, "q" | "stage"> = {},
): Promise<Page<ConversationSummary>> {
  return requestJson<Page<ConversationSummary>>(
    withQuery("/api/conversations", { limit, offset, q: filters.q, stage: filters.stage }),
  );
}

export async function getConversation(id: string): Promise<ConversationDetail> {
  return requestJson<ConversationDetail>(`/api/conversations/${id}`);
}

export async function updateConversation(
  id: string,
  input: ConversationUpdate,
): Promise<ConversationSummary> {
  return requestJson<ConversationSummary>(`/api/conversations/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteConversation(id: string): Promise<void> {
  return requestJson<void>(`/api/conversations/${id}`, { method: "DELETE" });
}

export async function sendConversationMessage(
  conversationId: string,
  content: string,
  signal: AbortSignal,
): Promise<Response> {
  const response = await fetch(apiUrl(`/api/conversations/${conversationId}/messages`), {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ content }),
    signal,
  });
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorDetail(response));
  }
  return response;
}

export async function generateConversationRecommendations(
  conversationId: string,
  signal: AbortSignal,
): Promise<Response> {
  const response = await fetch(apiUrl(`/api/conversations/${conversationId}/recommendations`), {
    method: "POST",
    credentials: "include",
    headers: { Accept: "text/event-stream" },
    signal,
  });
  if (!response.ok) {
    throw new ApiError(response.status, await readErrorDetail(response));
  }
  return response;
}

export async function register(input: RegisterInput): Promise<RegisterResponse> {
  return requestJson<RegisterResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function login(email: string, password: string): Promise<User> {
  return requestJson<User>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function logout(): Promise<void> {
  return requestJson<void>("/api/auth/logout", { method: "POST" });
}

export async function getCurrentUser(): Promise<User> {
  return requestJson<User>("/api/auth/me");
}

export async function verifyEmail(token: string): Promise<OkResponse> {
  return requestJson<OkResponse>("/api/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

export async function forgotPassword(email: string): Promise<ForgotPasswordResponse> {
  return requestJson<ForgotPasswordResponse>("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token: string, newPassword: string): Promise<OkResponse> {
  return requestJson<OkResponse>("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, new_password: newPassword }),
  });
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<OkResponse> {
  return requestJson<OkResponse>("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
}

export async function updateMe(input: UserUpdate): Promise<User> {
  return requestJson<User>("/api/me", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function getMyResources(): Promise<UserResources> {
  return requestJson<UserResources>("/api/me/resources");
}

export async function getReadiness(): Promise<Readiness> {
  return requestJson<Readiness>("/api/me/readiness");
}

export async function createLlmConfig(input: UserLlmConfigCreate): Promise<UserLlmConfig> {
  return requestJson<UserLlmConfig>("/api/me/llm-configs", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateLlmConfig(
  id: string,
  input: UserLlmConfigUpdate,
): Promise<UserLlmConfig> {
  return requestJson<UserLlmConfig>(`/api/me/llm-configs/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteLlmConfig(id: string): Promise<void> {
  return requestJson<void>(`/api/me/llm-configs/${id}`, { method: "DELETE" });
}

export async function activateLlmConfig(id: string): Promise<UserLlmConfig> {
  return requestJson<UserLlmConfig>(`/api/me/llm-configs/${id}/activate`, { method: "POST" });
}

export async function createSearchConfig(input: UserSearchConfigCreate): Promise<UserSearchConfig> {
  return requestJson<UserSearchConfig>("/api/me/search-configs", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateSearchConfig(
  id: string,
  input: UserSearchConfigUpdate,
): Promise<UserSearchConfig> {
  return requestJson<UserSearchConfig>(`/api/me/search-configs/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteSearchConfig(id: string): Promise<void> {
  return requestJson<void>(`/api/me/search-configs/${id}`, { method: "DELETE" });
}

export async function activateSearchConfig(id: string): Promise<UserSearchConfig> {
  return requestJson<UserSearchConfig>(`/api/me/search-configs/${id}/activate`, {
    method: "POST",
  });
}

export async function activatePlatformLlm(providerId: string): Promise<void> {
  return requestJson<void>(`/api/me/platform/llm/${providerId}/activate`, { method: "POST" });
}

export async function activatePlatformSearch(providerId: string): Promise<void> {
  return requestJson<void>(`/api/me/platform/search/${providerId}/activate`, { method: "POST" });
}

export async function listRecipients(limit = 100, offset = 0): Promise<Page<Recipient>> {
  return requestJson<Page<Recipient>>(withQuery("/api/me/recipients", { limit, offset }));
}

export async function createRecipient(input: RecipientInput): Promise<Recipient> {
  return requestJson<Recipient>("/api/me/recipients", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateRecipient(id: string, input: RecipientUpdate): Promise<Recipient> {
  return requestJson<Recipient>(`/api/me/recipients/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function deleteRecipient(id: string): Promise<void> {
  return requestJson<void>(`/api/me/recipients/${id}`, { method: "DELETE" });
}

export async function listFavorites(
  params: { limit?: number; offset?: number; target_type?: FavoriteTargetType } = {},
): Promise<Page<FavoriteOut>> {
  return requestJson<Page<FavoriteOut>>(
    withQuery("/api/me/favorites", {
      limit: params.limit ?? 100,
      offset: params.offset ?? 0,
      target_type: params.target_type,
    }),
  );
}

export async function createFavorite(input: FavoriteCreate): Promise<FavoriteOut> {
  return requestJson<FavoriteOut>("/api/me/favorites", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function deleteFavorite(id: string): Promise<void> {
  return requestJson<void>(`/api/me/favorites/${id}`, { method: "DELETE" });
}

export async function listGifts(limit = 100, offset = 0, q?: string): Promise<Page<Gift>> {
  return requestJson<Page<Gift>>(withQuery("/api/gifts", { limit, offset, q }));
}

export function getStoredAdminToken(): string {
  if (typeof window === "undefined") return "";
  return window.sessionStorage.getItem(ADMIN_TOKEN_KEY) ?? "";
}

export function storeAdminToken(token: string): void {
  if (typeof window === "undefined") return;
  if (token) {
    window.sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    window.sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

export function getAdminStats(token: string): Promise<AdminStats> {
  return requestJson<AdminStats>("/api/admin/stats", undefined, token);
}

export interface AdminListParams {
  limit?: number;
  offset?: number;
  query?: string;
}

export function listAdminGifts(
  token: string,
  params: AdminListParams & { category?: string; isActive?: boolean | null } = {},
): Promise<Page<Gift>> {
  return requestJson<Page<Gift>>(
    withQuery("/api/admin/gifts", {
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
      q: params.query,
      category: params.category,
      is_active: params.isActive,
    }),
    undefined,
    token,
  );
}

export function createAdminGift(token: string, input: GiftInput): Promise<Gift> {
  return requestJson<Gift>(
    "/api/admin/gifts",
    { method: "POST", body: JSON.stringify(input) },
    token,
  );
}

export function updateAdminGift(
  token: string,
  id: string,
  input: Partial<GiftInput>,
): Promise<Gift> {
  return requestJson<Gift>(
    `/api/admin/gifts/${id}`,
    { method: "PATCH", body: JSON.stringify(input) },
    token,
  );
}

export function deleteAdminGift(token: string, id: string): Promise<void> {
  return requestJson<void>(`/api/admin/gifts/${id}`, { method: "DELETE" }, token);
}

export function listAdminConversations(
  token: string,
  params: AdminListParams & { stage?: string } = {},
): Promise<Page<ConversationSummary>> {
  return requestJson<Page<ConversationSummary>>(
    withQuery("/api/admin/conversations", {
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
      q: params.query,
      stage: params.stage,
    }),
    undefined,
    token,
  );
}

export function listAdminRecommendations(
  token: string,
  params: AdminListParams = {},
): Promise<Page<AdminRecommendation>> {
  return requestJson<Page<AdminRecommendation>>(
    withQuery("/api/admin/recommendations", {
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
      q: params.query,
    }),
    undefined,
    token,
  );
}

export function getAdminConversation(token: string, id: string): Promise<ConversationDetail> {
  return requestJson<ConversationDetail>(`/api/admin/conversations/${id}`, undefined, token);
}

export function deleteAdminConversation(token: string, id: string): Promise<void> {
  return requestJson<void>(`/api/admin/conversations/${id}`, { method: "DELETE" }, token);
}

export function listAdminRecipients(
  token: string,
  params: AdminListParams = {},
): Promise<Page<Recipient>> {
  return requestJson<Page<Recipient>>(
    withQuery("/api/admin/recipients", {
      limit: params.limit ?? 50,
      offset: params.offset ?? 0,
      q: params.query,
    }),
    undefined,
    token,
  );
}

export function getAdminLlmStatus(token: string): Promise<LlmStatus> {
  return requestJson<LlmStatus>("/api/admin/llm/status", undefined, token);
}

export function listAdminLlmProviders(token: string): Promise<LlmProviderList> {
  return requestJson<LlmProviderList>("/api/admin/llm/providers", undefined, token);
}

export function createAdminLlmProvider(
  token: string,
  input: LlmProviderCreate,
): Promise<LlmProvider> {
  return requestJson<LlmProvider>(
    "/api/admin/llm/providers",
    { method: "POST", body: JSON.stringify(input) },
    token,
  );
}

export function updateAdminLlmProvider(
  token: string,
  id: string,
  input: LlmProviderUpdate,
): Promise<LlmProvider> {
  return requestJson<LlmProvider>(
    `/api/admin/llm/providers/${id}`,
    { method: "PATCH", body: JSON.stringify(input) },
    token,
  );
}

export function activateAdminLlmProvider(token: string, id: string): Promise<LlmProvider> {
  return requestJson<LlmProvider>(
    `/api/admin/llm/providers/${id}/activate`,
    { method: "POST" },
    token,
  );
}

export function deleteAdminLlmProvider(token: string, id: string): Promise<void> {
  return requestJson<void>(`/api/admin/llm/providers/${id}`, { method: "DELETE" }, token);
}

export function probeAdminLlmModels(
  token: string,
  input: { base_url: string; api_key?: string; provider_id?: string },
): Promise<{ items: LlmModelOption[] }> {
  return requestJson<{ items: LlmModelOption[] }>(
    "/api/admin/llm/probe",
    { method: "POST", body: JSON.stringify(input) },
    token,
  );
}

export function describeError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "请求失败，请稍后重试";
}
