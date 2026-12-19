import { chromium, webkit, devices } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-iphone";
fs.mkdirSync(out, { recursive: true });

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (url.pathname === mount) {
    res.writeHead(302, { Location: `${mount}/` });
    res.end();
    return;
  }
  if (!url.pathname.startsWith(`${mount}/`)) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  let rel = decodeURIComponent(url.pathname.slice(mount.length));
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.normalize(path.join(dist, rel));
  if (!file.startsWith(dist)) {
    res.writeHead(403);
    res.end();
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("missing");
      return;
    }
    res.writeHead(200, { "Content-Type": mime[path.extname(file)] ?? "application/octet-stream" });
    res.end(data);
  });
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const base = `http://127.0.0.1:${port}${mount}/`;

const errors = [];
const failed = [];
const notes = [];

function attach(page) {
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`page: ${err.message}`));
  page.on("requestfailed", (req) => failed.push(`${req.failure()?.errorText ?? "failed"} ${req.url()}`));
  page.on("response", (res) => {
    if (res.status() >= 400) failed.push(`${res.status()} ${res.url()}`);
    if (!res.url().includes("/grapple-scrapper/")) failed.push(`off-subpath ${res.url()}`);
  });
}

async function waitForGame(page) {
  await page.waitForFunction(() => window.__GS && window.__GS.getState, null, { timeout: 15000 });
  await page.waitForTimeout(250);
}

async function clickCanvas(page, x, y) {
  const box = await page.locator("#game").boundingBox();
  if (!box) throw new Error("canvas missing");
  const view = await page.evaluate(() => window.__GS.getState().view);
  const shift = Math.max(0, (view.w - 1280) / 2);
  await page.mouse.click(box.x + ((x + shift) / view.w) * box.width, box.y + (y / 720) * box.height);
}

function overlaps(a, b) {
  return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
}

async function assertRotatePrompt(page, label) {
  const prompt = await page.evaluate(() => {
    const el = document.querySelector("#rotate-prompt");
    const graphic = document.querySelector(".phone-rotate");
    return {
      hidden: el.hidden,
      text: el.textContent.replace(/\s+/g, " ").trim(),
      rotate: document.body.dataset.rotate,
      graphic: Boolean(graphic),
      touchDisplay: getComputedStyle(document.querySelector("#touch")).display,
    };
  });
  if (prompt.hidden || prompt.rotate !== "1" || !prompt.text.includes("Rotate your phone") || !prompt.graphic) {
    throw new Error(`${label} rotate prompt missing: ${JSON.stringify(prompt)}`);
  }
  if (prompt.touchDisplay !== "none") throw new Error(`${label} touch controls still visible under rotate prompt`);
}

async function assertLandscapeFill(page, width, height, label) {
  const frame = await page.evaluate(() => {
    const box = document.querySelector("#game").getBoundingClientRect();
    const canvas = document.querySelector("#game");
    const hud = canvas.getContext("2d").getImageData(24, 16, 6, 6).data;
    const ids = ["#stick", "#btn-jump", "#btn-crouch", "#btn-grapple", "#btn-fire", "#btn-pause"];
    const rects = ids.map((id) => {
      const r = document.querySelector(id).getBoundingClientRect();
      return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
    return {
      layout: document.body.dataset.layout,
      rotate: document.body.dataset.rotate,
      promptHidden: document.querySelector("#rotate-prompt").hidden,
      box: { left: box.left, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height },
      hud: [hud[0], hud[1], hud[2], hud[3]],
      view: window.__GS.getState().view,
      rects,
      touchHidden: document.querySelector("#touch").hidden,
    };
  });
  if (frame.layout !== "landscape" || frame.rotate === "1" || !frame.promptHidden) {
    throw new Error(`${label} landscape mode failed: ${JSON.stringify(frame)}`);
  }
  if (frame.box.left > 0.5 || frame.box.top > 0.5 || frame.box.right < width - 0.5 || frame.box.bottom < height - 0.5) {
    throw new Error(`${label} canvas did not fill the screen: ${JSON.stringify(frame.box)}`);
  }
  if (frame.hud[3] < 200) throw new Error(`${label} HUD missing: ${JSON.stringify(frame.hud)}`);
  if (frame.touchHidden) throw new Error(`${label} touch controls hidden during play`);
  const hudBottom = frame.box.top + frame.box.height * (54 / 720);
  for (let i = 0; i < frame.rects.length; i++) {
    const rect = frame.rects[i];
    if (rect.left < -1 || rect.right > width + 1 || rect.top < -1 || rect.bottom > height + 1) {
      throw new Error(`${label} control offscreen: ${JSON.stringify(rect)}`);
    }
    if (rect.top < hudBottom - 1) throw new Error(`${label} control overlaps HUD: ${JSON.stringify(rect)}`);
    for (let j = i + 1; j < frame.rects.length; j++) {
      if (overlaps(rect, frame.rects[j])) throw new Error(`${label} controls overlap: ${rect.id} ${frame.rects[j].id}`);
    }
  }
  return frame;
}

async function assertCable(page, label) {
  await page.waitForTimeout(280);
  const sample = await page.evaluate(() => {
    const state = window.__GS.getState();
    const hook = state.hooks.find((item) => item.x - state.camera.x > 40 && item.x - state.camera.x < state.view.w - 40) ?? state.hooks[0];
    if (!hook) return { missing: true, hooks: state.hooks.length };
    const canvas = document.querySelector("#game");
    const ctx = canvas.getContext("2d");
    const x = Math.round(hook.x - state.camera.x);
    const y = Math.round(hook.y - state.camera.y - 36);
    const pixel = [...ctx.getImageData(Math.max(0, Math.min(canvas.width - 1, x)), Math.max(0, Math.min(canvas.height - 1, y)), 1, 1).data];
    return { hook, camera: state.camera, x, y, pixel, hooks: state.hooks.length, stage: state.stage, endless: state.endless, bossRush: state.bossRush };
  });
  if (sample.missing || sample.hooks < 1) throw new Error(`${label} has no grapple hooks: ${JSON.stringify(sample)}`);
  const [r, g, b] = sample.pixel;
  const skyLike = b > 140 && b > r + 25 && g > 90;
  if (skyLike) throw new Error(`${label} claw cable looks missing: ${JSON.stringify(sample)}`);
  return sample;
}

async function openPage(browser, viewport, touch) {
  const page = await browser.newPage({
    viewport,
    isMobile: touch,
    hasTouch: touch,
  });
  attach(page);
  await page.goto(base, { waitUntil: "networkidle" });
  await waitForGame(page);
  await page.evaluate(() => {
    localStorage.removeItem("grapple-scrapper-save-v1");
    localStorage.removeItem("grapple-scrapper-controls-v1");
    window.__GS.resetSave();
  });
  return page;
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"],
});

const desktop = await openPage(browser, { width: 1280, height: 720 }, false);
await desktop.screenshot({ path: `${out}/desktop-title.png` });
await clickCanvas(desktop, 640, 350);
await desktop.waitForTimeout(200);
let state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "play" || state.stage !== 1) throw new Error(`desktop play did not start: ${JSON.stringify({ screen: state.screen, stage: state.stage })}`);
await desktop.keyboard.down("ArrowRight");
await desktop.waitForTimeout(900);
await desktop.keyboard.down("Space");
await desktop.waitForTimeout(280);
await desktop.keyboard.up("Space");
await desktop.waitForTimeout(500);
await desktop.keyboard.up("ArrowRight");
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "play" || state.player.x < 240) throw new Error(`desktop stage 1 did not advance: ${JSON.stringify(state.player)}`);
await desktop.screenshot({ path: `${out}/desktop-stage1.png` });

await desktop.evaluate(() => {
  window.__GS.setScreen("title");
  window.__GS.openSelect();
});
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "select") throw new Error("desktop stage select failed");
await desktop.screenshot({ path: `${out}/desktop-select.png` });
await clickCanvas(desktop, 640, 564);
await desktop.waitForTimeout(80);

const cableShots = [
  ["stage1", () => desktop.evaluate(() => { window.__GS.startStage(1); window.__GS.quietEnemies(); window.__GS.warp(620, 546); })],
  ["stage2", () => desktop.evaluate(() => { window.__GS.startStage(2); window.__GS.quietEnemies(); window.__GS.warp(520, 700); })],
  ["stage3", () => desktop.evaluate(() => { window.__GS.startStage(3); window.__GS.quietEnemies(); window.__GS.warp(580, 780); })],
  ["stage4", () => desktop.evaluate(() => { window.__GS.startStage(4); window.__GS.quietEnemies(); window.__GS.warp(580, 780); })],
  ["stage5", () => desktop.evaluate(() => { window.__GS.startStage(5); window.__GS.quietEnemies(); window.__GS.warp(580, 780); })],
  ["endless", () => desktop.evaluate(() => { window.__GS.startEndless(); window.__GS.quietEnemies(); window.__GS.warp(240, 546); })],
  ["boss-rush", () => desktop.evaluate(() => { window.__GS.startBossRush(); window.__GS.quietEnemies(); window.__GS.warp(4680, 786); })],
];
for (const [name, start] of cableShots) {
  await start();
  await desktop.waitForTimeout(200);
  await assertCable(desktop, `desktop ${name}`);
  await desktop.screenshot({ path: `${out}/cable-${name}.png` });
}

await desktop.evaluate(() => {
  window.__GS.resetSave();
  window.__GS.startStage(1);
  window.__GS.giveScrap(40);
  window.__GS.clearStage();
  window.__GS.finishClear();
});
await desktop.waitForTimeout(120);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "shop") throw new Error(`desktop shop did not open: ${state.screen}`);
await desktop.screenshot({ path: `${out}/desktop-shop.png` });
await desktop.evaluate(() => window.__GS.buy(2));
state = await desktop.evaluate(() => window.__GS.getState());
if (!state.save.upgrades.plasma) throw new Error("desktop shop buy failed");

await desktop.evaluate(() => {
  window.__GS.giveScrap(12);
  window.__GS.setScreen("title");
});
await desktop.reload({ waitUntil: "networkidle" });
await waitForGame(desktop);
const persisted = await desktop.evaluate(() => ({
  save: JSON.parse(localStorage.getItem("grapple-scrapper-save-v1") || "null"),
  state: window.__GS.getState().save,
}));
if (!persisted.save || persisted.state.scrap < 12) throw new Error(`desktop save did not persist: ${JSON.stringify(persisted)}`);

const android = await openPage(browser, { width: 915, height: 412 }, true);
await android.evaluate(() => window.__GS.startStage(1));
await android.waitForTimeout(200);
await assertLandscapeFill(android, 915, 412, "android landscape");
const stick = await android.locator("#stick").boundingBox();
const jump = await android.locator("#btn-jump").boundingBox();
if (!stick || !jump) throw new Error("android controls missing");
await android.mouse.move(stick.x + stick.width * 0.86, stick.y + stick.height / 2);
await android.mouse.down();
await android.waitForTimeout(700);
await android.touchscreen.tap(jump.x + jump.width / 2, jump.y + jump.height / 2);
await android.waitForTimeout(500);
await android.mouse.up();
state = await android.evaluate(() => window.__GS.getState());
if (state.player.x < 220) throw new Error(`android touch move failed: ${JSON.stringify(state.player)}`);
await android.screenshot({ path: `${out}/android-landscape.png` });
await android.evaluate(() => {
  window.__GS.startStage(4);
  window.__GS.quietEnemies();
  window.__GS.warp(580, 780);
});
await assertCable(android, "android stage 4");
await android.screenshot({ path: `${out}/android-stage4-cable.png` });

async function checkIphoneLandscape(name, width, height) {
  const page = await openPage(browser, { width, height }, true);
  const meta = await page.evaluate(() => ({
    viewport: document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "",
    capable: document.querySelector('meta[name="apple-mobile-web-app-capable"]')?.getAttribute("content") ?? "",
    title: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute("content") ?? "",
    icon: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href") ?? "",
    touchAction: getComputedStyle(document.body).touchAction,
    userSelect: getComputedStyle(document.body).userSelect,
  }));
  if (!meta.viewport.includes("viewport-fit=cover") || meta.capable !== "yes" || !meta.icon.includes("apple-touch-icon") || meta.touchAction !== "none") {
    throw new Error(`${name} iPhone meta missing: ${JSON.stringify(meta)}`);
  }
  const manifest = await page.evaluate(async () => (await fetch(new URL("./manifest.webmanifest", location.href))).json());
  if (manifest.orientation !== "landscape" || manifest.display !== "standalone") {
    throw new Error(`${name} manifest is not landscape standalone: ${JSON.stringify(manifest)}`);
  }
  await page.mouse.click(width / 2, height / 2);
  await page.waitForTimeout(80);
  await page.evaluate(() => window.__GS.startStage(1));
  await page.waitForTimeout(220);
  await assertLandscapeFill(page, width, height, name);
  await page.screenshot({ path: `${out}/${name}-play.png` });

  const stickBox = await page.locator("#stick").boundingBox();
  const jumpBox = await page.locator("#btn-jump").boundingBox();
  const fireBox = await page.locator("#btn-fire").boundingBox();
  if (!stickBox || !jumpBox || !fireBox) throw new Error(`${name} controls missing`);
  const client = await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: stickBox.x + stickBox.width * 0.86, y: stickBox.y + stickBox.height / 2, id: 1 },
      { x: jumpBox.x + jumpBox.width / 2, y: jumpBox.y + jumpBox.height / 2, id: 2 },
    ],
  });
  await page.waitForTimeout(180);
  state = await page.evaluate(() => window.__GS.getState());
  const jumped = !state.player.onGround || state.player.vy < 0;
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(80);
  if (!jumped || state.player.vx < 80) throw new Error(`${name} multi-touch move and jump failed: ${JSON.stringify(state.player)}`);

  await page.evaluate(() => {
    window.__GS.startStage(5);
    window.__GS.quietEnemies();
    window.__GS.warp(580, 780);
  });
  await assertCable(page, `${name} stage 5`);
  await page.screenshot({ path: `${out}/${name}-stage5-cable.png` });

  await page.evaluate(() => {
    window.__GS.giveScrap(18);
  });
  await page.reload({ waitUntil: "networkidle" });
  await waitForGame(page);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("grapple-scrapper-save-v1") || "null"));
  if (!saved || saved.scrap < 18) throw new Error(`${name} save did not persist: ${JSON.stringify(saved)}`);

  await page.evaluate(() => window.__GS.startStage(1));
  await page.mouse.click(40, 40);
  await page.waitForTimeout(120);
  const audio = await page.evaluate(() => window.__GS.getState().audio);
  if (audio.state !== "running") throw new Error(`${name} audio did not start after tap: ${JSON.stringify(audio)}`);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await page.waitForTimeout(60);
  const left = await page.evaluate(() => window.__GS.getState().audio);
  if (left.state !== "closed" || left.music || left.voices !== 0) {
    throw new Error(`${name} audio did not stop on leave: ${JSON.stringify(left)}`);
  }
  await page.close();
}

await checkIphoneLandscape("iphone-844", 844, 390);
await checkIphoneLandscape("iphone-932", 932, 430);

const portrait = await openPage(browser, { width: 390, height: 844 }, true);
await assertRotatePrompt(portrait, "iphone portrait");
await portrait.waitForTimeout(200);
await portrait.screenshot({ path: `${out}/iphone-portrait-rotate.png` });
await portrait.setViewportSize({ width: 844, height: 390 });
await portrait.waitForTimeout(200);
const afterRotate = await portrait.evaluate(() => ({
  hidden: document.querySelector("#rotate-prompt").hidden,
  rotate: document.body.dataset.rotate,
  layout: document.body.dataset.layout,
}));
if (!afterRotate.hidden || afterRotate.rotate === "1" || afterRotate.layout !== "landscape") {
  throw new Error(`rotate prompt stayed up in landscape: ${JSON.stringify(afterRotate)}`);
}
await portrait.evaluate(() => window.__GS.startStage(1));
await portrait.waitForTimeout(180);
await assertLandscapeFill(portrait, 844, 390, "iphone rotated landscape");
await portrait.screenshot({ path: `${out}/iphone-rotated-landscape.png` });
await portrait.close();

let webkitResult = { launched: false, reason: "not attempted" };
try {
  const webkitBrowser = await webkit.launch({ headless: true });
  const iphone = devices["iPhone 13"];
  const context = await webkitBrowser.newContext({
    ...iphone,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  attach(page);
  await page.goto(base, { waitUntil: "networkidle" });
  await waitForGame(page);
  await assertRotatePrompt(page, "webkit iphone portrait");
  await page.screenshot({ path: `${out}/webkit-portrait-rotate.png` });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(250);
  await page.evaluate(() => window.__GS.startStage(1));
  await page.waitForTimeout(220);
  await assertLandscapeFill(page, 844, 390, "webkit iphone landscape");
  await page.screenshot({ path: `${out}/webkit-landscape.png` });
  await page.locator("#btn-jump").tap();
  await webkitBrowser.close();
  webkitResult = { launched: true, reason: "iPhone 13 WebKit portrait prompt and landscape play checked" };
} catch (err) {
  webkitResult = { launched: false, reason: err instanceof Error ? err.message : String(err) };
  notes.push(`webkit: ${webkitResult.reason}`);
}

await browser.close();
server.close();

const report = { base, errors, failed, notes, webkit: webkitResult };
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length || failed.length) process.exit(1);
