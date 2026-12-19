import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-update";
fs.mkdirSync(out, { recursive: true });

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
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

function overlaps(a, b) {
  return !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"],
});

const desktop = await browser.newPage({ viewport: { width: 1280, height: 720 } });
attach(desktop);
await desktop.goto(base, { waitUntil: "networkidle" });
await waitForGame(desktop);
await desktop.screenshot({ path: `${out}/title.png` });

await desktop.keyboard.press("Enter");
await desktop.waitForTimeout(350);
let state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "play") throw new Error(`expected play, got ${state.screen}`);
if (state.audio.held || state.audio.muted) throw new Error(`audio should be playing: ${JSON.stringify(state.audio)}`);

await desktop.keyboard.down("ArrowUp");
await desktop.waitForTimeout(180);
state = await desktop.evaluate(() => window.__GS.getState());
await desktop.keyboard.up("ArrowUp");
if (!state.player.onGround) throw new Error("Up arrow jumped instead of aiming");

const groundY = state.player.y;
await desktop.keyboard.press("Space");
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.player.onGround || state.player.y >= groundY - 8 || state.player.vy >= 0) {
  throw new Error(`keyboard jump failed: y=${state.player.y} vy=${state.player.vy} ground=${state.player.onGround}`);
}
await desktop.screenshot({ path: `${out}/jump.png` });
await desktop.waitForTimeout(700);
state = await desktop.evaluate(() => window.__GS.getState());
if (!state.player.onGround) throw new Error("player did not land after jump");

await desktop.evaluate(() => window.__GS.warp(500, 546));
await desktop.waitForTimeout(80);
await desktop.keyboard.down("ArrowUp");
await desktop.keyboard.down("KeyZ");
await desktop.waitForTimeout(340);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.grapple !== "swing") throw new Error(`grapple broke after jump, got ${state.grapple}`);
await desktop.screenshot({ path: `${out}/swing.png` });
await desktop.keyboard.up("KeyZ");
await desktop.keyboard.up("ArrowUp");
await desktop.waitForTimeout(200);

state = await desktop.evaluate(() => window.__GS.getState());
if (state.audio.state !== "running" || state.audio.master <= 0) {
  throw new Error(`audio not running before hide: ${JSON.stringify(state.audio)}`);
}
await desktop.evaluate(() => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  document.dispatchEvent(new Event("visibilitychange"));
});
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.audio.state !== "suspended" || state.audio.music || state.audio.master > 0.001) {
  throw new Error(`visibility hide did not silence audio: ${JSON.stringify(state.audio)}`);
}

await desktop.evaluate(() => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
  document.dispatchEvent(new Event("visibilitychange"));
});
await desktop.waitForTimeout(120);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.audio.state !== "running" || state.audio.master <= 0) {
  throw new Error(`audio did not resume when visible: ${JSON.stringify(state.audio)}`);
}

await desktop.keyboard.press("KeyP");
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "pause" || !state.audio.held || state.audio.music) {
  throw new Error(`pause did not silence audio: ${JSON.stringify(state)}`);
}
await desktop.keyboard.press("KeyP");
await desktop.waitForTimeout(120);

const mobile = await browser.newPage({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
});
attach(mobile);
await mobile.goto(base, { waitUntil: "networkidle" });
await waitForGame(mobile);
await mobile.evaluate(() => window.__GS.startStage(1));
await mobile.waitForTimeout(300);
const mobileLayout = await mobile.evaluate(() => {
  const ids = ["#btn-jump", "#btn-grapple", "#btn-fire", "#btn-pause"];
  const rects = ids.map((id) => {
    const el = document.querySelector(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width };
  });
  return { hidden: document.querySelector("#touch")?.hidden ?? true, rects };
});
if (mobileLayout.hidden || mobileLayout.rects.some((r) => !r || r.width < 40)) {
  throw new Error(`mobile controls missing: ${JSON.stringify(mobileLayout)}`);
}
for (let i = 0; i < mobileLayout.rects.length; i++) {
  for (let j = i + 1; j < mobileLayout.rects.length; j++) {
    if (overlaps(mobileLayout.rects[i], mobileLayout.rects[j])) {
      throw new Error(`mobile buttons overlap: ${mobileLayout.rects[i].id} ${mobileLayout.rects[j].id}`);
    }
  }
}
const jumpBox = mobileLayout.rects[0];
await mobile.touchscreen.tap(jumpBox.left + jumpBox.width / 2, jumpBox.top + 20);
await mobile.waitForTimeout(90);
state = await mobile.evaluate(() => window.__GS.getState());
if (state.player.onGround || state.player.vy >= 0) {
  throw new Error(`touch jump failed: ${JSON.stringify(state.player)}`);
}
await mobile.screenshot({ path: `${out}/mobile.png` });

const portrait = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
attach(portrait);
await portrait.goto(base, { waitUntil: "networkidle" });
await waitForGame(portrait);
await portrait.evaluate(() => window.__GS.startStage(1));
await portrait.waitForTimeout(300);
const portraitLayout = await portrait.evaluate(() => {
  const ids = ["#stick", "#btn-jump", "#btn-grapple", "#btn-fire", "#btn-pause"];
  return ids.map((id) => {
    const r = document.querySelector(id).getBoundingClientRect();
    return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  });
});
for (let i = 0; i < portraitLayout.length; i++) {
  for (let j = i + 1; j < portraitLayout.length; j++) {
    if (overlaps(portraitLayout[i], portraitLayout[j])) {
      throw new Error(`portrait controls overlap: ${portraitLayout[i].id} ${portraitLayout[j].id}`);
    }
  }
  const r = portraitLayout[i];
  if (r.left < -1 || r.right > 391 || r.top < -1 || r.bottom > 845) {
    throw new Error(`portrait control offscreen: ${JSON.stringify(r)}`);
  }
}
await portrait.screenshot({ path: `${out}/portrait.png` });

const leaving = await browser.newPage({ viewport: { width: 1280, height: 720 } });
attach(leaving);
await leaving.goto(base, { waitUntil: "networkidle" });
await waitForGame(leaving);
await leaving.keyboard.press("Enter");
await leaving.waitForTimeout(300);
await leaving.evaluate(() => window.dispatchEvent(new Event("pagehide")));
await leaving.waitForTimeout(80);
state = await leaving.evaluate(() => window.__GS.getState());
if (state.audio.state !== "closed" || state.audio.music || state.audio.voices !== 0) {
  throw new Error(`pagehide did not close audio: ${JSON.stringify(state.audio)}`);
}

await browser.close();
server.close();

const report = { base, errors, failed };
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length || failed.length) process.exit(1);
