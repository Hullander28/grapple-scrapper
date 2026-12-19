import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-subpath";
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
    res.writeHead(404, { "Content-Type": "text/plain" });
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
      res.writeHead(404, { "Content-Type": "text/plain" });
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

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

const errors = [];
const failed = [];
const seen = [];

page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
});
page.on("pageerror", (err) => errors.push(`page: ${err.message}`));
page.on("requestfailed", (req) => {
  failed.push(`${req.failure()?.errorText ?? "failed"} ${req.url()}`);
});
page.on("response", (res) => {
  seen.push({ url: res.url(), status: res.status() });
  if (res.status() >= 400) failed.push(`${res.status()} ${res.url()}`);
});

await page.goto(base, { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__GS && window.__GS.getState, null, { timeout: 15000 });
await page.screenshot({ path: `${out}/title.png` });

const titleState = await page.evaluate(() => window.__GS.getState());
if (titleState.screen !== "title") throw new Error(`expected title, got ${titleState.screen}`);

await page.keyboard.press("Enter");
await page.waitForTimeout(400);
let state = await page.evaluate(() => window.__GS.getState());
if (state.screen !== "play" || state.stage !== 1) {
  throw new Error(`expected stage 1 play, got ${state.screen} stage ${state.stage}`);
}
await page.screenshot({ path: `${out}/stage1.png` });

await page.evaluate(() => window.__GS.warp(500, 546));
await page.keyboard.down("ArrowUp");
await page.keyboard.down("KeyZ");
await page.waitForTimeout(360);
state = await page.evaluate(() => window.__GS.getState());
if (state.grapple !== "swing") throw new Error(`expected swing, got ${state.grapple}`);
await page.screenshot({ path: `${out}/swing.png` });
await page.keyboard.up("KeyZ");
await page.keyboard.up("ArrowUp");

await page.evaluate(() => {
  window.__GS.giveScrap(40);
  window.__GS.clearStage();
  window.__GS.finishClear();
});
await page.waitForTimeout(300);
state = await page.evaluate(() => window.__GS.getState());
if (state.screen !== "shop") throw new Error(`expected shop, got ${state.screen}`);
await page.screenshot({ path: `${out}/shop.png` });

const assetCheck = await page.evaluate(async () => {
  const names = [
    "hero_idle.png", "hero_run.png", "hero_swing.png", "hero_fire.png",
    "hero_run_0.png", "hero_run_1.png", "hero_run_2.png", "hero_run_3.png", "hero_run_4.png", "hero_run_5.png",
    "hero_crouch.png", "hero_crouch_fire.png",
    "mech_scout.png", "mech_riot.png", "mech_riot_open.png", "mech_hover.png", "mech_boss.png",
    "mech_flame.png", "mech_furnace.png",
    "riot_shield.png", "girder.png", "hook.png", "claw.png", "bolt.png", "burst.png",
    "sky.jpg", "foundry.jpg", "shop.jpg",
  ];
  const results = [];
  for (const name of names) {
    const url = new URL(`./assets/${name}`, window.location.href).href;
    const res = await fetch(url);
    results.push({ name, url, status: res.status, ok: res.ok });
  }
  return results;
});

const audio = await page.evaluate(async () => {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return { ok: false, reason: "no AudioContext" };
  const ctx = new Ctx();
  if (ctx.state === "suspended") await ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  gain.gain.value = 0;
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.05);
  const state = ctx.state;
  await ctx.close();
  return { ok: state === "running" || state === "closed", state };
});

await browser.close();
server.close();

const badAssets = assetCheck.filter((item) => !item.ok);
const report = {
  base,
  errors,
  failed,
  requests: seen,
  assets: assetCheck,
  audio,
  badAssets,
};
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ base, errors, failed, badAssets, audio, requestCount: seen.length }, null, 2));

if (errors.length || failed.length || badAssets.length || !audio.ok) process.exit(1);
