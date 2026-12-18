export type ChatRole = "agent" | "user";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
}

export type SessionStage = "empty" | "interview" | "generating" | "done";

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

export interface Recommendation {
  gift_id: string;
  name: string;
  category: string;
  price: number;
  match_score: number;
  reason: string;
  evidence: Evidence;
  caution: string;
  tags: string[];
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
}
