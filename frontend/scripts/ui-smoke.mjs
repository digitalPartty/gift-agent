import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE_URL = process.env.UI_BASE_URL ?? "http://localhost:3000";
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

const shotsDir = process.env.UI_SHOTS_DIR ?? path.join(process.cwd(), ".ui-shots");
fs.mkdirSync(shotsDir, { recursive: true });

let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
};

const browser = await chromium.launch({ executablePath, headless: true });

try {
  // ---------------------------------------------------------------- desktop
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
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
      fonts: {
        wenkai: document.fonts.check('16px "LXGW WenKai"'),
        noto: document.fonts.check('16px "Noto Sans SC Variable"'),
        mono: document.fonts.check('16px "IBM Plex Mono"'),
      },
      docWidth: document.documentElement.scrollWidth,
      innerWidth,
      header: box("header"),
      chat: box("#panel-chat"),
      brief: box("#panel-brief"),
      h1: document.querySelector("#panel-brief h1")?.textContent?.trim(),
      cards: [...document.querySelectorAll("#panel-brief article h3")].map((n) =>
        n.textContent?.trim(),
      ),
      briefBg: getComputedStyle(document.querySelector("#panel-brief > div")).backgroundColor,
      paperBg: getComputedStyle(document.body).backgroundColor,
      headingFont: getComputedStyle(document.querySelector("#panel-brief h1")).fontFamily,
      giftNameFont: getComputedStyle(document.querySelector("#panel-brief article h3")).fontFamily,
      techLayers: {
        grid: document.querySelectorAll(".tech-grid").length,
        glow: document.querySelectorAll(".panel-glow").length,
        beam: document.querySelectorAll(".scan-beam").length,
      },
    };
  });

  check("page title", initial.title.includes("Gift Agent"), initial.title);
  check(
    "three fonts loaded",
    Object.values(initial.fonts).every(Boolean),
    JSON.stringify(initial.fonts),
  );
  check(
    "no horizontal overflow (desktop)",
    initial.docWidth <= initial.innerWidth,
    `${initial.docWidth}/${initial.innerWidth}`,
  );
  check("top bar 56px", initial.header?.h === 56);
  check(
    "desktop split 480 / 960",
    initial.chat?.w === 480 && initial.brief?.w === 960,
    JSON.stringify([initial.chat, initial.brief]),
  );
  check("brief heading", initial.h1 === "给小周的生日礼物", initial.h1);
  check("three recommendation cards", initial.cards.length === 3, JSON.stringify(initial.cards));
  check("brief uses void background", initial.briefBg === "rgb(5, 12, 10)", initial.briefBg);
  check("page uses void background", initial.paperBg === "rgb(5, 12, 10)", initial.paperBg);
  check(
    "heading uses Noto Sans SC, gift name keeps LXGW WenKai",
    initial.headingFont.includes("Noto Sans SC Variable") &&
      initial.giftNameFont.includes("LXGW WenKai"),
    JSON.stringify([initial.headingFont, initial.giftNameFont]),
  );
  check(
    "tech surface layers present",
    initial.techLayers.grid > 0 && initial.techLayers.glow > 0 && initial.techLayers.beam > 0,
    JSON.stringify(initial.techLayers),
  );

  // Auto reveal of the first evidence line.
  let autoEvidence = true;
  try {
    await page.waitForSelector(".evidence-path", { timeout: 4000 });
  } catch {
    autoEvidence = false;
  }
  const autoState = await page.evaluate(() => ({
    activePhrase: document.querySelector(".evidence-phrase.is-active")?.textContent?.trim() ?? null,
    activeSource:
      document
        .querySelector('[data-evidence-source][class*="border-amber"]')
        ?.getAttribute("data-evidence-source") ?? null,
  }));
  check("auto evidence line appears", autoEvidence, JSON.stringify(autoState));
  check(
    "auto evidence points at tripod clue",
    autoState.activePhrase === "一直没买三脚架" && autoState.activeSource === "tripod",
  );
  await page.screenshot({ path: path.join(shotsDir, "desktop-home.png") });

  // Wait for the auto reveal to go away.
  await page.waitForTimeout(3000);

  // Hover the second phrase.
  const phrases = page.locator(".evidence-phrase");
  await phrases.nth(1).hover();
  await page.waitForTimeout(300);
  const hoverState = await page.evaluate(() => {
    const source = document.querySelector('[data-evidence-source="photography"]');
    const caption = document.querySelector("#evidence-caption-g-strap-leather");
    return {
      paths: document.querySelectorAll(".evidence-path").length,
      activePhrase:
        document.querySelector(".evidence-phrase.is-active")?.textContent?.trim() ?? null,
      sourceHighlighted: source?.className.includes("border-amber") ?? false,
      captionHidden: caption?.getAttribute("aria-hidden"),
      captionOpacity: caption ? getComputedStyle(caption).opacity : null,
      expanded: document
        .querySelector('[data-evidence-phrase="g-strap-leather"]')
        ?.getAttribute("aria-expanded"),
    };
  });
  check("hover draws evidence line", hoverState.paths === 1, JSON.stringify(hoverState));
  check(
    "hover highlights the source chip",
    hoverState.activePhrase === "周末常带着微单出门" && hoverState.sourceHighlighted,
    JSON.stringify(hoverState),
  );
  check(
    "caption visible and expanded",
    hoverState.captionHidden === "false" &&
      hoverState.captionOpacity === "1" &&
      hoverState.expanded === "true",
  );
  await page.screenshot({ path: path.join(shotsDir, "desktop-hover.png") });

  // Hover away clears.
  await page.mouse.move(20, 20);
  await page.waitForTimeout(250);
  check("hover away clears evidence line", (await page.locator(".evidence-path").count()) === 0);

  // Keyboard focus shows it too.
  await phrases.nth(1).focus();
  await page.waitForTimeout(250);
  check("keyboard focus shows evidence line", (await page.locator(".evidence-path").count()) === 1);

  // Click pins it even after focus leaves; Escape clears.
  await phrases.nth(1).click();
  await page.mouse.click(20, 20);
  await page.waitForTimeout(250);
  const pinned = await page.evaluate(() => ({
    paths: document.querySelectorAll(".evidence-path").length,
    expanded: document
      .querySelector('[data-evidence-phrase="g-strap-leather"]')
      ?.getAttribute("aria-expanded"),
  }));
  check(
    "click pins the evidence line",
    pinned.paths === 1 && pinned.expanded === "true",
    JSON.stringify(pinned),
  );
  await page.keyboard.press("Escape");
  await page.waitForTimeout(200);
  check("Escape clears pinned evidence", (await page.locator(".evidence-path").count()) === 0);

  // Third phrase (scrolled card): caption still shows the quote.
  await phrases.nth(2).scrollIntoViewIfNeeded();
  await phrases.nth(2).hover();
  await page.waitForTimeout(300);
  const thirdState = await page.evaluate(() => ({
    activePhrase: document.querySelector(".evidence-phrase.is-active")?.textContent?.trim() ?? null,
    caption:
      document.querySelector("#evidence-caption-g-film-starter")?.textContent?.trim() ?? null,
    sourceBorder: getComputedStyle(document.querySelector('[data-evidence-source="citywalk"]'))
      .borderColor,
  }));
  check(
    "third card evidence has a visible caption",
    thirdState.activePhrase === "喜欢在城市里随便走走" &&
      thirdState.caption?.includes("喜欢在城市里随便走走，拍拍照"),
    JSON.stringify(thirdState),
  );

  // New chat -> empty state -> scripted flow.
  await page.getByRole("button", { name: "新对话" }).click();
  await page.waitForTimeout(300);
  check(
    "new chat resets to empty state",
    (await page.locator("#panel-brief h1").textContent())?.trim() === "先不急着挑礼物。",
  );

  await page.getByRole("button", { name: /试试这个例子/ }).click();
  const suggestion = page.getByRole("button", {
    name: "一直没买三脚架，已经有一台微单，她对香水味有点敏感",
  });
  await suggestion.waitFor({ timeout: 4000 });
  const afterFirst = await page.evaluate(() => ({
    fields: document.querySelectorAll("[data-evidence-source]").length,
    title: document.querySelector("#panel-brief h1")?.textContent?.trim(),
    missing: document.body.textContent?.includes("她想要什么 / 已经有什么"),
  }));
  check(
    "scripted turn 1 fills 4 fields and asks one question",
    afterFirst.fields === 4 && afterFirst.title === "给小周的生日礼物" && afterFirst.missing,
    JSON.stringify(afterFirst),
  );

  await suggestion.click();
  const suggestion2 = page.getByRole("button", { name: "喜欢在城市里随便走走，拍拍照" });
  await suggestion2.waitFor({ timeout: 4000 });
  check(
    "scripted turn 2 fills 7 fields",
    (await page.locator("[data-evidence-source]").count()) === 7,
  );

  await suggestion2.click();
  await page.waitForTimeout(1000);
  const generatingText = await page.locator("#panel-brief").textContent();
  check("generating state shows progress", generatingText?.includes("在 68 件礼物里筛") ?? false);

  await page.waitForSelector("#panel-brief article", { timeout: 5000 });
  const doneState = await page.evaluate(() => ({
    cards: document.querySelectorAll("#panel-brief article").length,
    fields: document.querySelectorAll("[data-evidence-source]").length,
    seal: document.querySelector("#panel-brief")?.textContent?.includes("有据") ?? false,
    title: document.querySelector("#panel-brief h1")?.textContent?.trim(),
  }));
  check(
    "scripted flow ends with 3 cards, 8 fields and seal",
    doneState.cards === 3 &&
      doneState.fields === 8 &&
      doneState.seal &&
      doneState.title === "给小周的生日礼物",
    JSON.stringify(doneState),
  );

  let flowAuto = true;
  try {
    await page.waitForSelector(".evidence-path", { timeout: 3000 });
  } catch {
    flowAuto = false;
  }
  check("evidence auto-reveals after scripted completion", flowAuto);

  // Follow-up after completion.
  const textarea = page.locator("#chat-input");
  await textarea.fill("再便宜一点，最好 300 以内");
  await textarea.press("Enter");
  await page
    .getByText("演示对话到这里就结束了。接上后端后，我会按你的新要求重新检索。")
    .waitFor({ timeout: 3000 });
  check("follow-up after completion gets a reply", true);
  await page.screenshot({ path: path.join(shotsDir, "desktop-flow.png") });

  // Accessible names for buttons.
  const namelessButtons = await page.evaluate(
    () =>
      [...document.querySelectorAll("button")].filter(
        (b) => !(b.textContent?.trim() || b.getAttribute("aria-label")),
      ).length,
  );
  check("all buttons have accessible names", namelessButtons === 0, `${namelessButtons} unnamed`);

  // Independent controls must be at least 44x44; inline evidence phrases are
  // exempt by the coding standard (they follow the text line height).
  const smallTargets = await page.evaluate(() =>
    [...document.querySelectorAll("button:not(.evidence-phrase), textarea")]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          label: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 26),
          w: Math.round(r.width),
          h: Math.round(r.height),
        };
      })
      .filter((item) => item.w > 0 && item.h > 0 && (item.h < 44 || item.w < 44)),
  );
  console.log("SMALL_TARGETS", JSON.stringify(smallTargets));
  check(
    "independent controls are at least 44px",
    smallTargets.length === 0,
    JSON.stringify(smallTargets),
  );

  check("no console errors (desktop)", errors.length === 0, JSON.stringify(errors.slice(0, 3)));
  await context.close();

  // ----------------------------------------------------------------- mobile
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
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
    "mobile: no horizontal overflow",
    mobileInitial.docWidth <= mobileInitial.innerWidth,
    `${mobileInitial.docWidth}/${mobileInitial.innerWidth}`,
  );
  check(
    "mobile: chat shown, brief hidden, tabs visible",
    mobileInitial.chatVisible && !mobileInitial.briefVisible && mobileInitial.tabsVisible,
    JSON.stringify(mobileInitial),
  );
  await mobile.screenshot({ path: path.join(shotsDir, "mobile-chat.png") });

  await mobile.locator("#tab-brief").click();
  await mobile.waitForTimeout(250);
  const mobileBrief = await mobile.evaluate(() => ({
    chatVisible: !!document.querySelector("#panel-chat")?.offsetParent,
    briefVisible: !!document.querySelector("#panel-brief")?.offsetParent,
    docWidth: document.documentElement.scrollWidth,
    innerWidth,
  }));
  check(
    "mobile: tab switches to brief",
    !mobileBrief.chatVisible &&
      mobileBrief.briefVisible &&
      mobileBrief.docWidth <= mobileBrief.innerWidth,
    JSON.stringify(mobileBrief),
  );
  await mobile.screenshot({ path: path.join(shotsDir, "mobile-brief.png") });

  // Mobile new chat -> auto switch to brief on completion.
  await mobile.locator("#tab-chat").click();
  await mobile.getByRole("button", { name: "新对话" }).click();
  await mobile.waitForTimeout(200);
  await mobile.getByRole("button", { name: /试试这个例子/ }).click();
  await mobile
    .getByRole("button", { name: "一直没买三脚架，已经有一台微单，她对香水味有点敏感" })
    .waitFor({ timeout: 4000 });
  await mobile
    .getByRole("button", { name: "一直没买三脚架，已经有一台微单，她对香水味有点敏感" })
    .click();
  await mobile
    .getByRole("button", { name: "喜欢在城市里随便走走，拍拍照" })
    .waitFor({ timeout: 4000 });
  await mobile.getByRole("button", { name: "喜欢在城市里随便走走，拍拍照" }).click();
  await mobile.waitForSelector("#panel-brief article", { timeout: 6000 });
  await mobile.waitForTimeout(300);
  const mobileDone = await mobile.evaluate(() => ({
    briefVisible: !!document.querySelector("#panel-brief")?.offsetParent,
    chatVisible: !!document.querySelector("#panel-chat")?.offsetParent,
    selectedTab: document.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim(),
  }));
  check(
    "mobile: auto-switches to brief when recommendations arrive",
    mobileDone.briefVisible &&
      !mobileDone.chatVisible &&
      (mobileDone.selectedTab ?? "").startsWith("提案"),
    JSON.stringify(mobileDone),
  );
  await mobile.screenshot({ path: path.join(shotsDir, "mobile-done.png") });
  const mobileSmallTargets = await mobile.evaluate(() =>
    [...document.querySelectorAll("button:not(.evidence-phrase), textarea")]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          label: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 26),
          w: Math.round(r.width),
          h: Math.round(r.height),
        };
      })
      .filter((item) => item.w > 0 && item.h > 0 && (item.h < 44 || item.w < 44)),
  );
  check(
    "mobile: independent controls are at least 44px",
    mobileSmallTargets.length === 0,
    JSON.stringify(mobileSmallTargets),
  );
  check(
    "no console errors (mobile)",
    mobileErrors.length === 0,
    JSON.stringify(mobileErrors.slice(0, 3)),
  );
  await mobileContext.close();
} finally {
  await browser.close();
}

console.log(
  `\n${failed === 0 ? "ALL CHECKS PASSED" : `${failed} CHECK(S) FAILED`} · screenshots in ${shotsDir}`,
);
process.exitCode = failed === 0 ? 0 : 1;
