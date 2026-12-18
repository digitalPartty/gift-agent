import type { ProfileField } from "@/types/api";

export interface MockStep {
  fields: ProfileField[];
  missing: string[];
  reply: string;
  suggestions: string[];
  final?: boolean;
  progress?: string;
}

/**
 * Scripted conversation for the frontend demo. The real flow will come from the
 * SSE API in `POST /api/conversations/{id}/messages`.
 */
export const MOCK_STEPS: MockStep[] = [
  {
    fields: [
      { id: "relation", label: "关系", value: "女朋友", quote: "女朋友小周" },
      { id: "occasion", label: "场合", value: "生日", quote: "下周生日" },
      { id: "budget", label: "预算", value: "¥500 以内", quote: "预算 500 以内" },
      {
        id: "photography",
        label: "兴趣",
        value: "摄影",
        quote: "她喜欢摄影，周末常带着微单出门",
      },
    ],
    missing: ["她想要什么 / 已经有什么"],
    reply: "记下了。她有没有提过想要什么，或者已经有什么？",
    suggestions: ["一直没买三脚架，已经有一台微单，她对香水味有点敏感"],
  },
  {
    fields: [
      { id: "tripod", label: "心愿", value: "三脚架", quote: "一直没买三脚架" },
      { id: "camera", label: "已有", value: "微单相机", quote: "已经有一台微单了" },
      { id: "scent", label: "禁忌", value: "香味敏感", quote: "她对香水味有点敏感" },
    ],
    missing: ["她周末一般怎么过"],
    reply: "她周末一般怎么过？",
    suggestions: ["喜欢在城市里随便走走，拍拍照"],
  },
  {
    fields: [
      {
        id: "citywalk",
        label: "兴趣",
        value: "城市漫步",
        quote: "喜欢在城市里随便走走，拍拍照",
      },
    ],
    missing: [],
    reply: "够了。我从 68 件礼物里筛了 3 个，理由和避雷都写在右边了。",
    suggestions: [],
    final: true,
    progress: "在 68 件礼物里筛…",
  },
];
