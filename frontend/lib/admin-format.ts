import type { SessionStage } from "@/types/api";

export const STAGE_LABELS: Record<SessionStage, string> = {
  empty: "空白",
  interview: "追问中",
  ready: "待生成",
  generating: "生成中",
  done: "已出提案",
};

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}
