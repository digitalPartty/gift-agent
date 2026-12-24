import type { SearchProviderId } from "@/lib/search-providers";

export interface AdminUser {
  id: string;
  email: string;
  display_name: string;
  email_verified_at: string | null;
  is_disabled: boolean;
  platform_llm_enabled: boolean;
  platform_search_enabled: boolean;
  created_at: string;
  conversation_count: number;
  recipient_count: number;
  llm_config_count: number;
  search_config_count: number;
}

export interface AdminUserList {
  items: AdminUser[];
  total: number;
}

export interface AdminUserUpdate {
  is_disabled?: boolean;
  platform_llm_enabled?: boolean;
  platform_search_enabled?: boolean;
}

export type InviteStatus = "unused" | "used" | "revoked";

export interface Invite {
  id: string;
  code_prefix: string;
  created_at: string;
  used_at: string | null;
  used_by_user_id: string | null;
  used_by_email: string | null;
  revoked_at: string | null;
  status: InviteStatus;
}

export interface InviteList {
  items: Invite[];
  total: number;
}

export interface InviteCreated {
  invite: Invite;
  code: string;
}

export interface SearchProvider {
  id: string;
  provider: SearchProviderId | string;
  display_name: string;
  base_url: string | null;
  api_key_set: boolean;
  api_key_masked: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SearchProviderList {
  items: SearchProvider[];
  total: number;
}

export interface SearchProviderCreate {
  provider: SearchProviderId;
  display_name: string;
  api_key?: string;
  base_url?: string | null;
  is_active?: boolean;
}

export interface SearchProviderUpdate {
  display_name?: string;
  api_key?: string;
  base_url?: string | null;
  is_active?: boolean;
}
