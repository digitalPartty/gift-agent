export const SEARCH_PROVIDERS = [
  {
    value: "firecrawl",
    label: "Firecrawl",
    description: "网页抓取与搜索（API Key 可选，留空用原版免密搜索）",
  },
  { value: "tavily", label: "Tavily", description: "面向 AI 的搜索 API" },
  { value: "exa", label: "Exa", description: "语义搜索" },
  { value: "serper", label: "Serper", description: "Google 搜索 API" },
  { value: "bocha", label: "博查 Bocha", description: "中文搜索" },
  { value: "searxng", label: "SearXNG", description: "自建元搜索" },
] as const;

export type SearchProviderId = (typeof SEARCH_PROVIDERS)[number]["value"];

export const SEARCH_PROVIDER_IDS = SEARCH_PROVIDERS.map(
  (provider) => provider.value,
) as SearchProviderId[];
