export type ChatRole = "agent" | "user";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  created_at?: string;
}

export type SessionStage = "empty" | "interview" | "ready" | "generating" | "done";

export interface ProfileField {
  id: string;
  label: string;
  value: string;
  quote: string;
}

export interface Evidence {
  phrase: string;
  source_id: string;
}

export interface RecommendationVerification {
  source_verified: boolean;
  price_verified: boolean;
  in_stock: boolean | null;
  note: string;
}

export interface Recommendation {
  id: string;
  favorite_id?: string | null;
  gift_id: string;
  name: string;
  category: string;
  price: number;
  match_score: number;
  reason: string;
  evidence: Evidence;
  caution: string;
  tags: string[];
  source?: {
    title: string;
    url: string;
    snippet: string;
  } | null;
  verification?: RecommendationVerification | null;
}

export interface CoachReport {
  relationship_read: string;
  what_you_gain: string;
  how_to_give: string;
  script: string;
  if_not_met: string;
  boundaries: string;
}

export interface GiftBrief {
  title: string;
  recipient: string;
  meta: string[];
  fields: ProfileField[];
  missing: string[];
  recommendations: Recommendation[];
  stage: SessionStage;
  progress?: string;
  coach?: CoachReport | null;
}

export interface ConversationSummary {
  id: string;
  thread_id: string;
  title: string;
  stage: SessionStage;
  recipient_name: string | null;
  message_count: number;
  recommendation_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail {
  id: string;
  thread_id: string;
  title: string;
  stage: SessionStage;
  messages: ChatMessage[];
  brief: GiftBrief;
  suggestions: string[];
  recipient_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConversationCreate {
  title?: string;
  recipient_id?: string;
}

export interface ConversationUpdate {
  title: string;
}

export interface ConversationListParams {
  limit?: number;
  offset?: number;
  q?: string;
  stage?: SessionStage;
}

export interface StageEvent {
  stage: SessionStage;
  brief: GiftBrief;
}

export interface TokenEvent {
  message_id: string;
  delta: string;
}

export interface DoneEvent {
  message: ChatMessage;
  brief: GiftBrief;
  suggestions: string[];
  auto_generate?: boolean;
}

export interface ErrorEvent {
  detail: string;
}

export interface ProgressEvent {
  step: string;
  state: "running" | "done";
  detail?: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface Gift {
  id: string;
  name: string;
  category: string;
  price: number;
  currency: string;
  description: string;
  tags: string[];
  suitable_relations: string[];
  occasions: string[];
  style: string[];
  keywords: string[];
  reason_hint: string;
  risk_notes: string;
  buy_url: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type GiftInput = Omit<Gift, "id" | "created_at" | "updated_at">;

export interface Recipient {
  id: string;
  name: string | null;
  relation: string | null;
  birthday: string | null;
  profile: RecipientProfile;
  created_at: string;
  updated_at: string;
}

export interface RecipientProfile {
  occasion_text?: string | null;
  budget_min?: number | null;
  budget_max?: number | null;
  interests?: string[];
  taboos?: string[];
  already_has?: string[];
  gift_goal?: string | null;
  [key: string]: unknown;
}

export interface RecipientInput {
  name: string | null;
  relation: string | null;
  birthday: string | null;
  profile: RecipientProfile;
}

export type RecipientUpdate = Partial<RecipientInput>;

export interface User {
  id: string;
  email: string;
  display_name: string;
  email_verified_at: string | null;
  is_disabled: boolean;
  platform_llm_enabled: boolean;
  platform_search_enabled: boolean;
  created_at: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  display_name: string;
  invite_code: string;
}

export interface RegisterResponse {
  user: User;
  dev_verification_url?: string | null;
}

export interface OkResponse {
  ok: boolean;
}

export interface ForgotPasswordResponse extends OkResponse {
  dev_reset_url?: string | null;
}

export interface UserUpdate {
  display_name: string;
}

export type FavoriteTargetType = "recommendation" | "gift";

export interface FavoriteSnapshot {
  id?: string;
  conversation_id?: string;
  gift_id?: string;
  name?: string;
  category?: string;
  price?: number;
  currency?: string;
  match_score?: number;
  reason?: string;
  caution?: string;
  description?: string;
  tags?: string[];
  source?: {
    title?: string;
    url?: string;
    snippet?: string;
  } | null;
  verification?: RecommendationVerification | null;
  image_url?: string | null;
  buy_url?: string | null;
  [key: string]: unknown;
}

export interface FavoriteOut {
  id: string;
  target_type: FavoriteTargetType;
  target_id: string;
  snapshot: FavoriteSnapshot;
  created_at: string;
}

export interface FavoriteCreate {
  target_type: FavoriteTargetType;
  target_id: string;
}

export type ResourceSource = "own" | "platform";

export type SearchProviderName = "firecrawl" | "tavily" | "exa" | "serper" | "bocha" | "searxng";

export interface ReadinessItem {
  ready: boolean;
  source: ResourceSource | null;
  label: string | null;
  reason: string | null;
}

export interface Readiness {
  llm: ReadinessItem;
  search: ReadinessItem;
  chat_ready: boolean;
  recommendation_ready: boolean;
}

export interface ActiveSelection {
  source: ResourceSource;
  id: string;
}

export interface UserLlmConfig {
  id: string;
  display_name: string;
  base_url: string;
  model: string;
  extract_model: string | null;
  api_key_set: boolean;
  api_key_masked: string;
  created_at: string;
  updated_at: string;
}

export interface UserLlmConfigCreate {
  display_name: string;
  base_url: string;
  api_key: string;
  model: string;
  extract_model?: string | null;
}

export interface UserLlmConfigUpdate {
  display_name?: string;
  base_url?: string;
  api_key?: string;
  model?: string;
  extract_model?: string | null;
}

export interface UserSearchConfig {
  id: string;
  provider: string;
  display_name: string;
  base_url: string | null;
  api_key_set: boolean;
  api_key_masked: string;
  created_at: string;
  updated_at: string;
}

export interface UserSearchConfigCreate {
  provider: SearchProviderName;
  display_name: string;
  api_key: string;
  base_url?: string | null;
}

export interface UserSearchConfigUpdate {
  provider?: SearchProviderName;
  display_name?: string;
  api_key?: string;
  base_url?: string | null;
}

export interface PlatformLlm {
  id: string;
  provider_id: string;
  display_name: string;
  base_url: string;
  default_model: string;
  extract_model: string | null;
}

export interface PlatformSearch {
  id: string;
  provider: string;
  display_name: string;
  base_url: string | null;
}

export interface UserResources {
  llm_configs: UserLlmConfig[];
  search_configs: UserSearchConfig[];
  platform_llms: PlatformLlm[];
  platform_searches: PlatformSearch[];
  platform_llm_enabled: boolean;
  platform_search_enabled: boolean;
  active_llm: ActiveSelection | null;
  active_search: ActiveSelection | null;
  readiness: Readiness;
}

export interface GiftUsage {
  gift_id: string | null;
  name: string;
  count: number;
}

export interface AdminRecommendation {
  id: string;
  conversation_id: string;
  conversation_title: string;
  gift_id: string | null;
  name: string;
  category: string;
  price: number;
  match_score: number;
  reason: string;
  caution: string;
  source_title: string | null;
  source_url: string | null;
  created_at: string;
}

export interface AdminStats {
  total_gifts: number;
  active_gifts: number;
  total_conversations: number;
  total_messages: number;
  total_recommendations: number;
  total_recipients: number;
  top_gifts: GiftUsage[];
  recent_conversations: ConversationSummary[];
}

export interface LlmModelOption {
  id: string;
  display_name?: string | null;
}

export interface LlmProvider {
  id: string;
  provider_id: string;
  display_name: string;
  base_url: string;
  api_protocol: "openai-completions";
  models: LlmModelOption[];
  default_model: string;
  extract_model: string | null;
  is_active: boolean;
  api_key_set: boolean;
  api_key_masked: string;
  created_at: string;
  updated_at: string;
}

export interface LlmProviderList {
  items: LlmProvider[];
  total: number;
}

export interface LlmProviderCreate {
  provider_id: string;
  display_name: string;
  base_url: string;
  api_protocol: "openai-completions";
  api_key: string;
  models: LlmModelOption[];
  default_model: string;
  extract_model: string | null;
}

export interface LlmProviderUpdate {
  display_name?: string;
  base_url?: string;
  api_protocol?: "openai-completions";
  api_key?: string;
  models?: LlmModelOption[];
  default_model?: string;
  extract_model?: string | null;
  is_active?: boolean;
}

export interface LlmStatus {
  enabled: boolean;
  source: "database" | "environment" | "none";
  provider_id: string | null;
  display_name: string | null;
  model: string | null;
  extract_model: string | null;
}
