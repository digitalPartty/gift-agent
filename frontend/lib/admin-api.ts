import { requestJson, withQuery } from "@/lib/api";
import type {
  AdminUser,
  AdminUserList,
  AdminUserUpdate,
  InviteCreated,
  InviteList,
  SearchProvider,
  SearchProviderCreate,
  SearchProviderList,
  SearchProviderUpdate,
} from "@/types/admin";

export interface AdminPageParams {
  limit?: number;
  offset?: number;
  query?: string;
}

export function listAdminUsers(
  token: string,
  params: AdminPageParams = {},
): Promise<AdminUserList> {
  return requestJson<AdminUserList>(
    withQuery("/api/admin/users", {
      limit: params.limit ?? 20,
      offset: params.offset ?? 0,
      q: params.query,
    }),
    undefined,
    token,
  );
}

export function updateAdminUser(
  token: string,
  id: string,
  input: AdminUserUpdate,
): Promise<AdminUser> {
  return requestJson<AdminUser>(
    `/api/admin/users/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input) },
    token,
  );
}

export function listAdminInvites(token: string, params: AdminPageParams = {}): Promise<InviteList> {
  return requestJson<InviteList>(
    withQuery("/api/admin/invites", {
      limit: params.limit ?? 20,
      offset: params.offset ?? 0,
    }),
    undefined,
    token,
  );
}

export function createAdminInvite(token: string): Promise<InviteCreated> {
  return requestJson<InviteCreated>("/api/admin/invites", { method: "POST" }, token);
}

export function revokeAdminInvite(token: string, id: string): Promise<void> {
  return requestJson<void>(
    `/api/admin/invites/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    token,
  );
}

export function listAdminSearchProviders(token: string): Promise<SearchProviderList> {
  return requestJson<SearchProviderList>("/api/admin/search/providers", undefined, token);
}

export function createAdminSearchProvider(
  token: string,
  input: SearchProviderCreate,
): Promise<SearchProvider> {
  return requestJson<SearchProvider>(
    "/api/admin/search/providers",
    { method: "POST", body: JSON.stringify(input) },
    token,
  );
}

export function updateAdminSearchProvider(
  token: string,
  id: string,
  input: SearchProviderUpdate,
): Promise<SearchProvider> {
  return requestJson<SearchProvider>(
    `/api/admin/search/providers/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input) },
    token,
  );
}

export function deleteAdminSearchProvider(token: string, id: string): Promise<void> {
  return requestJson<void>(
    `/api/admin/search/providers/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    token,
  );
}
