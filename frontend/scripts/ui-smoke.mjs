import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = process.env.UI_BASE_URL ?? "http://localhost:3000";
const API_URL = process.env.API_URL ?? "http://127.0.0.1:8001";
const candidates = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);
const executablePath = candidates.find((candidate) => fs.existsSync(candidate));
if (!executablePath) throw new Error("Chrome/Edge not found; set CHROME_PATH");

function readAdminToken() {
  const envPath = path.resolve(process.cwd(), "../.env");
  if (!fs.existsSync(envPath)) return process.env.ADMIN_API_KEY ?? "";
  const line = fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .find((item) => item.startsWith("ADMIN_API_KEY="));
  return line?.slice("ADMIN_API_KEY=".length).trim() ?? process.env.ADMIN_API_KEY ?? "";
}

const adminToken = readAdminToken();
if (!adminToken) {
  throw new Error("ADMIN_API_KEY is missing; set it in ../.env before running verify:ui");
}

const shotsDir = process.env.UI_SHOTS_DIR ?? path.join(process.cwd(), ".ui-shots");
fs.mkdirSync(shotsDir, { recursive: true });

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

async function adminJson(pathname, init = {}) {
  const response = await fetch(`${API_URL}${pathname}`, {
    ...init,
    headers: {
      Accept: "application/json",
      "X-Admin-Token": adminToken,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers ?? {}),
    },
  });
  return response;
}

// Tiny OpenAI-compatible mock used only for the generation UI test. Search is still real.
const mockLlm = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (chunk) => (raw += chunk));
  req.on("end", () => {
    const send = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(data));
    };
    if (req.url?.endsWith("/models")) {
      send(200, { data: [{ id: "mock-model" }] });
      return;
    }
    if (!req.url?.endsWith("/chat/completions")) {
      send(404, { error: "not found" });
      return;
    }
    const payload = JSON.parse(raw || "{}");
    const messages = payload.messages ?? [];
    const system = messages[0]?.content ?? "";
    const user = messages[1]?.content ?? "";
    if (!system.includes("送礼与人情世故教练")) {
      send(400, { error: "unexpected prompt" });
      return;
    }
    const fields = JSON.parse(user.split("<fields>\n")[1].split("\n</fields>")[0]);
    const results = JSON.parse(user.split("<web_results>\n")[1].split("\n</web_results>")[0]);
    const goal = fields.find((field) => field.id === "goal") ?? fields[0];
    const categories = ["实用", "纪念", "体验"];
    const body = {
      reply: "mock 教练已整理好送礼策略和礼物方向。",
      coach: {
        relationship_read: "你希望借生日向上司表达心意。",
        what_you_gain: "对方可能记住你的用心，但这不等于任何回报承诺。",
        how_to_give: "提前想好由头，私下、简短、自然地说。",
        script: "一点小心意，谢谢您平时的照顾。",
        if_not_met: "没有回馈也别追问，保持正常的工作关系。",
        boundaries: "别送超出人情常规的贵重物品，公职人员要守合规红线。",
      },
      recommendations: results.slice(0, 3).map((result, index) => ({
        name: `礼物方向 ${index + 1}`,
        category: categories[index],
        price: 0,
        match_score: 4.6 - index * 0.1,
        reason: `${goal.quote}。${result.snippet || result.title}`,
        caution: "量力而行，别让对方有压力。",
        evidence_source_id: goal.id,
        source_url: result.url,
        tags: ["体面", "实用"],
      })),
    };
    send(200, {
      choices: [{ message: { role: "assistant", content: JSON.stringify(body) } }],
    });
  });
});
await new Promise((resolve) => mockLlm.listen(0, "127.0.0.1", resolve));
const mockLlmPort = mockLlm.address().port;

const browser = await chromium.launch({ executablePath, headless: true });
let createdGiftName = "";
let createdGiftId = "";
let createdLlmProviderId = "";
let testConversationId = "";

try {
  // ------------------------------------------------------ desktop (light)
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(String(error)));

  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);

  const initial = await page.evaluate(() => {
    const box = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.x),
        y: Math.round(r.y),
        w: Math.round(r.width),
        h: Math.round(r.height),
      };
    };
    return {
      title: document.title,
      theme: document.documentElement.dataset.theme,
      docWidth: document.documentElement.scrollWidth,
      innerWidth,
      header: box("header"),
      chat: box("#panel-chat"),
      brief: box("#panel-brief"),
      glassPanels: document.querySelectorAll(".glass-panel").length,
      wallpaper: !!document.querySelector(".app-wall"),
      lucideIcons: document.querySelectorAll("svg.lucide").length,
    };
  });
  check("page title", initial.title.includes("Gift Agent"), initial.title);
  check("light theme active by default", initial.theme === "light", initial.theme);
  check(
    "no horizontal overflow (desktop)",
    initial.docWidth <= initial.innerWidth,
    `${initial.docWidth}/${initial.innerWidth}`,
  );
  check("top bar 64px", initial.header?.h === 64, String(initial.header?.h));
  check(
    "desktop split: chat narrower than brief",
    (initial.chat?.w ?? 0) >= 360 &&
      (initial.chat?.w ?? 0) <= 480 &&
      (initial.brief?.w ?? 0) > (initial.chat?.w ?? 0),
    JSON.stringify([initial.chat, initial.brief]),
  );
  check(
    "glass materials present",
    initial.glassPanels === 2 && initial.wallpaper,
    JSON.stringify(initial),
  );
  check("lucide icon system present", initial.lucideIcons >= 10, String(initial.lucideIcons));

  // New chat -> real conversation flow: chat streams first, then waits for explicit generation.
  await page.getByRole("button", { name: "新对话" }).click();
  await page.getByRole("heading", { name: "先不急着挑礼物。" }).waitFor({ timeout: 4000 });
  check("new chat resets to empty state", true);

  await page.getByRole("button", { name: /试试这个例子/ }).click();
  const goalSuggestion = page.getByRole("button", {
    name: "想维护好关系，表达一下心意",
    exact: true,
  });
  await goalSuggestion.waitFor({ timeout: 10000 });
  const afterFirst = await page.evaluate(() => ({
    fields: document.querySelectorAll("[data-evidence-source]").length,
    title: document.querySelector("#panel-brief h1")?.textContent?.trim(),
    missingGoal: document.body.textContent?.includes("送礼目的") ?? false,
    cards: document.querySelectorAll("[data-recommendation-card]").length,
  }));
  check(
    "turn 1 fills 4 fields, asks 送礼目的 and has no recommendations yet",
    afterFirst.fields === 4 &&
      afterFirst.title === "给小周的生日礼物" &&
      afterFirst.missingGoal &&
      afterFirst.cards === 0,
    JSON.stringify(afterFirst),
  );

  await goalSuggestion.click();
  const generateButton = page.getByRole("button", { name: "生成礼物推荐", exact: true });
  await generateButton.waitFor({ timeout: 15000 });
  const readyState = await page.evaluate(() => ({
    fields: document.querySelectorAll("[data-evidence-source]").length,
    cards: document.querySelectorAll("[data-recommendation-card]").length,
    readyCopy:
      document.querySelector("#panel-brief")?.textContent?.includes("条件差不多齐了") ?? false,
  }));
  check(
    "after the goal the flow stops at ready and waits for the user",
    readyState.fields === 5 && readyState.cards === 0 && readyState.readyCopy,
    JSON.stringify(readyState),
  );
  await page.screenshot({ path: path.join(shotsDir, "desktop-ready.png") });

  const mockProviderPayload = {
    provider_id: `e2e-mock-${Date.now()}`,
    display_name: "E2E Mock",
    base_url: `http://127.0.0.1:${mockLlmPort}/v1`,
    api_protocol: "openai-completions",
    api_key: "sk-e2e-mock",
    models: [{ id: "mock-model", display_name: "Mock Model" }],
    default_model: "mock-model",
  };
  const createdProviderRes = await adminJson("/api/admin/llm/providers", {
    method: "POST",
    body: JSON.stringify(mockProviderPayload),
  });
  if (!createdProviderRes.ok) {
    throw new Error(`create mock provider failed: ${createdProviderRes.status}`);
  }
  const createdProvider = await createdProviderRes.json();
  createdLlmProviderId = createdProvider.id;
  await adminJson(`/api/admin/llm/providers/${createdProvider.id}/activate`, { method: "POST" });

  await generateButton.click();
  await page.locator("#coach-heading").waitFor({ timeout: 90000 });
  await page.waitForFunction(
    () => document.querySelectorAll("[data-recommendation-card]").length >= 3,
    { timeout: 30000 },
  );
  const doneState = await page.evaluate(() => ({
    cards: [...document.querySelectorAll("[data-recommendation-card] h3")].map((n) =>
      n.textContent?.trim(),
    ),
    fields: document.querySelectorAll("[data-evidence-source]").length,
    seal: document.querySelector("#panel-brief")?.textContent?.includes("有据") ?? false,
    title: document.querySelector("#panel-brief h1")?.textContent?.trim(),
    coachSections: document.querySelectorAll("[data-coach-section]").length,
    sources: document.querySelectorAll("[data-recommendation-card] a[target='_blank']").length,
    sourceText: document
      .querySelector("[data-recommendation-card] a[target='_blank']")
      ?.textContent?.trim(),
  }));
  check(
    "explicit generation adds coach report, 3 sourced cards and the seal",
    doneState.cards.length === 3 &&
      doneState.fields === 5 &&
      doneState.seal &&
      doneState.title === "给小周的生日礼物" &&
      doneState.coachSections === 6 &&
      doneState.sources === 3 &&
      Boolean(doneState.sourceText),
    JSON.stringify(doneState),
  );

  let autoEvidence = true;
  try {
    await page.waitForSelector(".evidence-path", { timeout: 5000 });
  } catch {
    autoEvidence = false;
  }
  const autoState = await page.evaluate(() => ({
    activePhrase: document.querySelector(".evidence-phrase.is-active")?.textContent?.trim() ?? null,
    activeSource:
      document
        .querySelector('[data-evidence-source][class*="source-active"]')
        ?.getAttribute("data-evidence-source") ?? null,
  }));
  check("auto evidence line appears", autoEvidence, JSON.stringify(autoState));
  check(
    "auto evidence points at the goal clue",
    autoState.activePhrase === "想维护好关系" && autoState.activeSource === "goal",
    JSON.stringify(autoState),
  );
  await page.screenshot({ path: path.join(shotsDir, "desktop-light.png") });
  await page.waitForTimeout(2800);

  const phrases = page.locator(".evidence-phrase");
  await phrases.nth(1).hover();
  await page.waitForTimeout(300);
  const hoverState = await page.evaluate(() => {
    const source = document.querySelector('[data-evidence-source="goal"]');
    return {
      paths: document.querySelectorAll(".evidence-path").length,
      activePhrase:
        document.querySelector(".evidence-phrase.is-active")?.textContent?.trim() ?? null,
      sourceHighlighted: source?.className.includes("source-active") ?? false,
    };
  });
  check(
    "hover draws evidence line to the goal clue",
    hoverState.paths === 1 &&
      hoverState.activePhrase === "想维护好关系" &&
      hoverState.sourceHighlighted,
    JSON.stringify(hoverState),
  );
  await page.mouse.move(20, 20);
  await page.waitForTimeout(250);
  check("hover away clears evidence line", (await page.locator(".evidence-path").count()) === 0);

  await phrases.nth(1).focus();
  await page.waitForTimeout(250);
  check("keyboard focus shows evidence line", (await page.locator(".evidence-path").count()) === 1);
  await phrases.nth(1).click();
  await page.mouse.click(20, 20);
  await page.waitForTimeout(200);
  check("click pins the evidence line", (await page.locator(".evidence-path").count()) === 1);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check("Escape clears pinned evidence", (await page.locator(".evidence-path").count()) === 0);

  await adminJson(`/api/admin/llm/providers/${createdLlmProviderId}`, { method: "DELETE" });
  createdLlmProviderId = "";

  // Theme: light -> dark, persist across reload, back to light.
  await page.getByRole("button", { name: "暗色主题" }).click();
  await page.waitForTimeout(350);
  const dark = await page.evaluate(() => ({
    theme: document.documentElement.dataset.theme,
    stored: localStorage.getItem("theme"),
  }));
  check(
    "dark theme toggles",
    dark.theme === "dark" && dark.stored === "dark",
    JSON.stringify(dark),
  );
  await page.screenshot({ path: path.join(shotsDir, "desktop-dark.png") });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("[data-recommendation-card]", { timeout: 10000 });
  check(
    "theme persists after reload",
    (await page.evaluate(() => document.documentElement.dataset.theme)) === "dark",
  );
  check(
    "completed conversation restores after reload",
    (await page.locator("[data-recommendation-card]").count()) >= 3,
  );
  await page.getByRole("button", { name: "亮色主题" }).click();
  await page.waitForTimeout(250);
  check(
    "switches back to light theme",
    (await page.evaluate(() => document.documentElement.dataset.theme)) === "light",
  );

  // Capture the conversation for cleanup after the admin checks.
  try {
    const latest = await adminJson("/api/admin/conversations?limit=1");
    if (latest.ok) {
      const body = await latest.json();
      testConversationId = body.items?.[0]?.id ?? "";
    }
  } catch {
    // Cleanup is best-effort.
  }

  await page.getByRole("button", { name: "新对话" }).click();
  await page.getByRole("heading", { name: "先不急着挑礼物。" }).waitFor({ timeout: 4000 });

  // ------------------------------------------------------------ admin desktop
  await page.goto(`${BASE_URL}/admin`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "管理后台" }).waitFor({ timeout: 10000 });
  await page.getByLabel("管理密钥").fill(adminToken);
  await page.getByRole("button", { name: "进入后台" }).click();
  await page.getByRole("heading", { name: "今天，礼物库在做什么" }).waitFor({ timeout: 15000 });
  check("admin login reaches overview", true);
  check(
    "overview shows gift statistics",
    await page.getByText("上架礼物", { exact: true }).first().isVisible(),
  );

  await page.locator("aside").getByRole("button", { name: "礼物库" }).click();
  await page.locator("#gifts-heading").waitFor({ timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll("tbody tr").length > 10, {
    timeout: 10000,
  });
  check("gift table loads from database", (await page.locator("tbody tr").count()) >= 50);

  await page.locator("#gift-search").fill("三脚架");
  await page.getByRole("button", { name: "筛选" }).click();
  await page.waitForFunction(() => document.querySelectorAll("tbody tr").length === 1, {
    timeout: 10000,
  });
  check(
    "gift search filters the catalog",
    (await page.locator("tbody tr").first().textContent())?.includes("碳纤维旅行三脚架") ?? false,
  );
  await page.locator("#gift-search").fill("");
  await page.locator("#gift-status-filter").selectOption("all");
  await page.getByRole("button", { name: "筛选" }).click();
  await page.waitForFunction(() => document.querySelectorAll("tbody tr").length > 10, {
    timeout: 10000,
  });

  createdGiftName = `E2E 临时礼物 ${Date.now()}`;
  await page.getByRole("button", { name: "新增礼物" }).click();
  await page.getByRole("heading", { name: "新增礼物" }).waitFor({ timeout: 5000 });
  await page.getByLabel("礼物名称").fill(createdGiftName);
  await page.getByLabel("分类").fill("测试");
  await page.getByLabel("价格（元）").fill("88");
  await page.getByLabel("标签").fill("测试，临时");
  await page.getByLabel("推荐理由提示").fill("用于验证管理后台创建流程。");
  await page.getByLabel("避雷提示").fill("这是临时测试数据，验证后会清理。");
  await page.getByRole("button", { name: "创建礼物" }).click();
  await page
    .getByRole("heading", { name: "新增礼物" })
    .waitFor({ state: "hidden", timeout: 10000 });
  let giftRow = page.locator("tbody tr").filter({ hasText: createdGiftName });
  await giftRow.waitFor({ timeout: 10000 });
  check("admin creates a gift", (await giftRow.textContent())?.includes("¥88") ?? false);

  await giftRow.getByRole("button", { name: `编辑 ${createdGiftName}` }).click();
  await page.getByRole("heading", { name: "编辑礼物" }).waitFor({ timeout: 5000 });
  await page.getByLabel("价格（元）").fill("99");
  await page.getByRole("button", { name: "保存修改" }).click();
  await page
    .getByRole("heading", { name: "编辑礼物" })
    .waitFor({ state: "hidden", timeout: 10000 });
  giftRow = page.locator("tbody tr").filter({ hasText: createdGiftName });
  await page.waitForFunction(
    (name) => {
      const row = [...document.querySelectorAll("tbody tr")].find((tr) =>
        tr.textContent?.includes(name),
      );
      return row?.textContent?.includes("¥99") ?? false;
    },
    createdGiftName,
    { timeout: 10000 },
  );
  check("admin edits a gift", true);

  await giftRow.getByRole("button", { name: `下架 ${createdGiftName}` }).click();
  await page.getByRole("button", { name: `上架 ${createdGiftName}` }).waitFor({ timeout: 10000 });
  check("admin deactivates a gift", (await giftRow.textContent())?.includes("已下架") ?? false);
  await page.screenshot({ path: path.join(shotsDir, "admin-gifts.png") });

  // Best-effort cleanup of the temporary gift (unreferenced -> hard delete).
  try {
    const found = await adminJson(
      `/api/admin/gifts?q=${encodeURIComponent(createdGiftName)}&limit=10`,
    );
    if (found.ok) {
      const body = await found.json();
      const item = body.items?.find((gift) => gift.name === createdGiftName);
      if (item) {
        createdGiftId = item.id;
        await adminJson(`/api/admin/gifts/${item.id}`, { method: "DELETE" });
      }
    }
  } catch {
    // Cleanup is best-effort.
  }

  // ------------------------------------------------------------ model settings
  await page.locator("aside").getByRole("button", { name: "模型", exact: true }).click();
  await page.locator("#models-heading").waitFor({ timeout: 10000 });
  check("model settings opens from admin navigation", true);

  const llmProviderId = `e2e-gateway-${Date.now()}`;
  await page.getByRole("button", { name: "添加模型提供商" }).click();
  await page.getByRole("heading", { name: "添加模型提供商" }).waitFor({ timeout: 5000 });
  await page.getByLabel("Provider ID").fill(llmProviderId);
  await page.getByLabel("显示名称").fill("E2E 模型网关");
  await page.getByLabel("基础 URL").fill("https://e2e.example/v1");
  await page.getByLabel("API 密钥").fill("sk-e2e-1234567890abcdef");
  await page.getByLabel("手动添加模型 ID").fill("e2e-model");
  await page.getByRole("button", { name: "添加模型", exact: true }).click();
  check(
    "model dialog makes the first model the default",
    (await page.locator("#llm-default-model").inputValue()) === "e2e-model",
  );
  await page.getByRole("button", { name: "保存模型提供商" }).click();
  await page.getByRole("heading", { name: "E2E 模型网关" }).waitFor({ timeout: 10000 });
  const modelCardText =
    (await page.locator("article").filter({ hasText: "E2E 模型网关" }).textContent()) ?? "";
  check(
    "admin adds a model provider and the API key is masked",
    modelCardText.includes("当前使用") &&
      modelCardText.includes("sk-e2e") === false &&
      modelCardText.includes("••") === true,
  );
  const createdProviders = await adminJson("/api/admin/llm/providers");
  if (createdProviders.ok) {
    const body = await createdProviders.json();
    createdLlmProviderId = body.items?.find((item) => item.provider_id === llmProviderId)?.id ?? "";
  }
  const llmStatusAfter = await adminJson("/api/admin/llm/status");
  const statusBody = llmStatusAfter.ok ? await llmStatusAfter.json() : {};
  check(
    "database model provider becomes active without restart",
    statusBody.enabled === true && statusBody.source === "database",
    JSON.stringify(statusBody),
  );
  await page.screenshot({ path: path.join(shotsDir, "admin-models.png") });

  await page.getByRole("button", { name: "编辑 E2E 模型网关" }).click();
  await page.getByRole("heading", { name: "编辑模型提供商" }).waitFor({ timeout: 5000 });
  await page.getByLabel("显示名称").fill("E2E 模型网关 2");
  await page.getByRole("button", { name: "保存修改" }).click();
  await page.getByRole("heading", { name: "E2E 模型网关 2" }).waitFor({ timeout: 10000 });
  check("admin edits a model provider without re-entering the key", true);

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "删除 E2E 模型网关 2" }).click();
  await page
    .getByRole("heading", { name: "E2E 模型网关 2" })
    .waitFor({ state: "hidden", timeout: 10000 });
  await page.waitForFunction(() => document.body.innerText.includes("还没有模型提供商"), {
    timeout: 10000,
  });
  check("admin deletes a model provider", true);
  const llmStatusCleared = await adminJson("/api/admin/llm/status");
  const clearedBody = llmStatusCleared.ok ? await llmStatusCleared.json() : {};
  check("no active provider falls back to rules", clearedBody.enabled === false);

  await page.locator("aside").getByRole("button", { name: "会话记录" }).click();
  await page.locator("#conversations-heading").waitFor({ timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll("tbody tr").length >= 1, {
    timeout: 10000,
  });
  await page
    .locator("tbody tr")
    .first()
    .getByRole("button", { name: /查看会话/ })
    .click();
  await page.locator("#conversation-known-heading").waitFor({ timeout: 10000 });
  const detailText = (await page.locator("dialog[open]").textContent()) ?? "";
  check(
    "admin opens conversation detail with profile, messages and proposals",
    detailText.includes("已知线索") &&
      detailText.includes("对话") &&
      detailText.includes("推荐结果"),
  );
  await page.getByRole("button", { name: "关闭会话详情" }).click();
  await page.locator("dialog[open]").waitFor({ state: "hidden", timeout: 5000 });
  check("admin closes conversation detail", true);
  await page.screenshot({ path: path.join(shotsDir, "admin-conversations.png") });

  const namelessButtons = await page.evaluate(
    () =>
      [...document.querySelectorAll("button")].filter(
        (button) => !(button.textContent?.trim() || button.getAttribute("aria-label")),
      ).length,
  );
  check(
    "all admin buttons have accessible names",
    namelessButtons === 0,
    `${namelessButtons} unnamed`,
  );
  check("no console errors (desktop)", errors.length === 0, JSON.stringify(errors.slice(0, 4)));
  await context.close();

  // ------------------------------------------------------------- mobile
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: "light",
    reducedMotion: "no-preference",
    isMobile: true,
    hasTouch: true,
  });
  const mobile = await mobileContext.newPage();
  const mobileErrors = [];
  mobile.on("console", (message) => {
    if (message.type() === "error") mobileErrors.push(message.text());
  });
  mobile.on("pageerror", (error) => mobileErrors.push(String(error)));

  await mobile.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await mobile.evaluate(() => document.fonts.ready);
  const mobileInitial = await mobile.evaluate(() => ({
    docWidth: document.documentElement.scrollWidth,
    innerWidth,
    chatVisible: !!document.querySelector("#panel-chat")?.offsetParent,
    briefVisible: !!document.querySelector("#panel-brief")?.offsetParent,
    tabsVisible: !!document.querySelector("#tab-chat")?.offsetParent,
  }));
  check(
    "mobile: no horizontal overflow and chat-first layout",
    mobileInitial.docWidth <= mobileInitial.innerWidth &&
      mobileInitial.chatVisible &&
      !mobileInitial.briefVisible &&
      mobileInitial.tabsVisible,
    JSON.stringify(mobileInitial),
  );
  await mobile.locator("#tab-brief").click();
  await mobile.waitForTimeout(250);
  check(
    "mobile: tab switches to brief",
    (await mobile.locator("#panel-brief").isVisible()) &&
      !(await mobile.locator("#panel-chat").isVisible()),
  );
  await mobile.screenshot({ path: path.join(shotsDir, "mobile-brief.png") });

  await mobileContext.addInitScript((token) => {
    window.sessionStorage.setItem("gift-agent-admin-token", token);
  }, adminToken);
  await mobile.goto(`${BASE_URL}/admin`, { waitUntil: "networkidle" });
  await mobile.getByRole("heading", { name: "今天，礼物库在做什么" }).waitFor({ timeout: 15000 });
  const mobileAdmin = await mobile.evaluate(() => ({
    docWidth: document.documentElement.scrollWidth,
    innerWidth,
    mobileNavVisible: !!document.querySelector('nav[aria-label="后台导航"]')?.offsetParent,
    sidebarVisible: !!document.querySelector("aside")?.offsetParent,
  }));
  check(
    "mobile admin: no overflow and top navigation replaces sidebar",
    mobileAdmin.docWidth <= mobileAdmin.innerWidth &&
      mobileAdmin.mobileNavVisible &&
      !mobileAdmin.sidebarVisible,
    JSON.stringify(mobileAdmin),
  );
  await mobile
    .locator('nav[aria-label="后台导航"]')
    .first()
    .getByRole("button", { name: "礼物库" })
    .click();
  await mobile.locator("#gifts-heading").waitFor({ timeout: 10000 });
  check(
    "mobile admin: gift table stays inside its scroll container",
    await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await mobile.screenshot({ path: path.join(shotsDir, "mobile-admin.png") });
  check(
    "no console errors (mobile)",
    mobileErrors.length === 0,
    JSON.stringify(mobileErrors.slice(0, 4)),
  );
  await mobileContext.close();
} finally {
  await browser.close();
  await new Promise((resolve) => mockLlm.close(resolve));
  if (testConversationId) {
    try {
      await adminJson(`/api/admin/conversations/${testConversationId}`, { method: "DELETE" });
    } catch {
      // Cleanup is best-effort.
    }
  }
  if (createdGiftId) {
    try {
      await adminJson(`/api/admin/gifts/${createdGiftId}`, { method: "DELETE" });
    } catch {
      // Cleanup is best-effort.
    }
  }
  if (createdLlmProviderId) {
    try {
      await adminJson(`/api/admin/llm/providers/${createdLlmProviderId}`, { method: "DELETE" });
    } catch {
      // Cleanup is best-effort.
    }
  }
}

console.log(
  `\n${failed === 0 ? "ALL CHECKS PASSED" : `${failed} CHECK(S) FAILED`} · screenshots in ${shotsDir}`,
);
process.exitCode = failed === 0 ? 0 : 1;
