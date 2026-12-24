import type { ChatMessage, GiftBrief, ProfileField, Recommendation } from "@/types/api";

export const DEMO_PROMPT = "女朋友小周下周生日，预算 500 以内。她喜欢摄影，周末常带着微单出门。";

export const EMPTY_GREETING: ChatMessage = {
  id: "m-greeting",
  role: "agent",
  content: "先不急着挑礼物。说说 TA 是谁、什么日子，预算大概多少？",
};

export const DEMO_MESSAGES: ChatMessage[] = [
  { id: "m-1", role: "agent", content: "先说说，TA 是谁？什么日子、预算大概多少？" },
  { id: "m-2", role: "user", content: DEMO_PROMPT },
  { id: "m-3", role: "agent", content: "记下了。她有没有提过想要什么，或者已经有什么？" },
  { id: "m-4", role: "user", content: "一直没买三脚架，已经有一台微单了。她对香水味有点敏感。" },
  { id: "m-5", role: "agent", content: "她周末一般怎么过？" },
  { id: "m-6", role: "user", content: "喜欢在城市里随便走走，拍拍照。" },
  {
    id: "m-7",
    role: "agent",
    content: "够了。我从 68 件礼物里筛了 3 个，理由和避雷都写在右边了。",
  },
];

export const DEMO_FIELDS: ProfileField[] = [
  { id: "relation", label: "关系", value: "女朋友", quote: "女朋友小周" },
  { id: "occasion", label: "场合", value: "生日", quote: "下周生日" },
  { id: "budget", label: "预算", value: "¥500 以内", quote: "预算 500 以内" },
  {
    id: "photography",
    label: "兴趣",
    value: "摄影",
    quote: "她喜欢摄影，周末常带着微单出门",
  },
  { id: "tripod", label: "心愿", value: "三脚架", quote: "一直没买三脚架" },
  { id: "camera", label: "已有", value: "微单相机", quote: "已经有一台微单了" },
  { id: "scent", label: "禁忌", value: "香味敏感", quote: "她对香水味有点敏感" },
  { id: "citywalk", label: "兴趣", value: "城市漫步", quote: "喜欢在城市里随便走走，拍拍照" },
];

export const DEMO_RECOMMENDATIONS: Recommendation[] = [
  {
    id: "rec-tripod-carbon",
    gift_id: "g-tripod-carbon",
    name: "碳纤维旅行三脚架",
    category: "摄影器材",
    price: 399,
    match_score: 4.6,
    reason:
      "她一直没买三脚架。这支收起来只有 36cm、1.1kg，能塞进通勤包；承重 4kg，够她那台微单用。",
    evidence: { phrase: "一直没买三脚架", source_id: "tripod" },
    caution: "别选云台不可微调的款；如果她常拍视频，优先看液压云台。",
    tags: ["摄影", "实用", "预算内"],
  },
  {
    id: "rec-strap-leather",
    gift_id: "g-strap-leather",
    name: "手工植鞣革相机背带",
    category: "摄影配件",
    price: 268,
    match_score: 4.4,
    reason:
      "她周末常带着微单出门。这条 3cm 宽的植鞣革背带越用越软，能分散肩部压力，也不加铆钉刮机身。",
    evidence: { phrase: "周末常带着微单出门", source_id: "photography" },
    caution: "植鞣革怕水，认准做了封边的；要刻字的话记得留够工期。",
    tags: ["手作", "日常", "预算内"],
  },
  {
    id: "rec-film-starter",
    gift_id: "g-film-starter",
    name: "胶片相机入门套装",
    category: "体验",
    price: 349,
    match_score: 4.2,
    reason:
      "她喜欢在城市里随便走走。胶片相机给她一个和微单不同的随手拍理由；套装带 3 卷胶片和冲扫券，不用自己找店。",
    evidence: { phrase: "喜欢在城市里随便走走", source_id: "citywalk" },
    caution: "避开冷门规格的胶卷；确认冲扫券有效期和寄回方式。",
    tags: ["体验", "城市漫步", "预算内"],
  },
];

export const DEMO_BRIEF: GiftBrief = {
  title: "给小周的生日礼物",
  recipient: "小周",
  meta: ["生日", "预算 ¥500 以内"],
  fields: DEMO_FIELDS,
  missing: [],
  recommendations: DEMO_RECOMMENDATIONS,
  stage: "done",
};

export const EMPTY_BRIEF: GiftBrief = {
  title: "",
  recipient: "",
  meta: [],
  fields: [],
  missing: ["给谁", "什么日子", "预算多少"],
  recommendations: [],
  stage: "empty",
};
