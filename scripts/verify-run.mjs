import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-run";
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

async function sampleRun(page, key, ms) {
  await page.keyboard.down(key);
  const frames = new Set();
  const poses = new Set();
  const start = Date.now();
  while (Date.now() - start < ms) {
    const state = await page.evaluate(() => window.__GS.getState());
    if (state.pose === "run") frames.add(state.runFrame);
    poses.add(state.pose);
    await page.waitForTimeout(40);
  }
  const state = await page.evaluate(() => window.__GS.getState());
  await page.keyboard.up(key);
  return { frames: [...frames], poses: [...poses], facing: state.player.facing, state };
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"],
});

const desktop = await browser.newPage({ viewport: { width: 1280, height: 720 } });
attach(desktop);
await desktop.goto(base, { waitUntil: "networkidle" });
await waitForGame(desktop);
await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(180, 546);
});
await desktop.waitForTimeout(120);

const right = await sampleRun(desktop, "ArrowRight", 900);
if (right.frames.length < 4) throw new Error(`right run did not cycle frames: ${JSON.stringify(right)}`);
if (right.facing !== 1) throw new Error(`expected facing right, got ${right.facing}`);
await desktop.screenshot({ path: `${out}/run-right.png` });

await desktop.waitForTimeout(250);
let state = await desktop.evaluate(() => window.__GS.getState());
if (state.pose !== "idle") throw new Error(`expected idle after stop, got ${state.pose}`);

const left = await sampleRun(desktop, "ArrowLeft", 900);
if (left.frames.length < 4) throw new Error(`left run did not cycle frames: ${JSON.stringify(left)}`);
if (left.facing !== -1) throw new Error(`expected facing left, got ${left.facing}`);
await desktop.screenshot({ path: `${out}/run-left.png` });

await desktop.keyboard.down("ArrowRight");
await desktop.waitForTimeout(180);
await desktop.keyboard.press("KeyX");
const fireFrames = new Set();
let sawRunFire = false;
for (let i = 0; i < 12; i++) {
  state = await desktop.evaluate(() => window.__GS.getState());
  if (state.pose === "run") {
    sawRunFire = true;
    fireFrames.add(state.runFrame);
  }
  if (state.pose === "fire") throw new Error("running fire froze into the standing fire pose");
  await desktop.waitForTimeout(40);
}
await desktop.keyboard.up("ArrowRight");
if (!sawRunFire || fireFrames.size < 2) {
  throw new Error(`run-fire did not keep cycling: pose frames ${[...fireFrames]}`);
}
await desktop.screenshot({ path: `${out}/run-fire.png` });

await desktop.keyboard.press("Space");
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.pose !== "air") throw new Error(`jump did not leave run pose: ${state.pose}`);
await desktop.waitForTimeout(700);

await desktop.keyboard.down("ArrowDown");
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.pose !== "crouch") throw new Error(`crouch transition failed: ${state.pose}`);
await desktop.keyboard.up("ArrowDown");

const mobile = await browser.newPage({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
});
attach(mobile);
await mobile.goto(base, { waitUntil: "networkidle" });
await waitForGame(mobile);
await mobile.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(180, 546);
});
await mobile.waitForTimeout(150);
const phone = await sampleRun(mobile, "ArrowRight", 900);
if (phone.frames.length < 4) throw new Error(`phone run did not cycle frames: ${JSON.stringify(phone)}`);
if (phone.facing !== 1) throw new Error(`phone facing failed: ${phone.facing}`);
await mobile.screenshot({ path: `${out}/phone-run.png` });

const assets = await desktop.evaluate(async () => {
  const names = [0, 1, 2, 3, 4, 5].map((i) => `hero_run_${i}.png`);
  const results = [];
  for (const name of names) {
    const res = await fetch(new URL(`./assets/${name}`, window.location.href));
    results.push({ name, status: res.status, ok: res.ok });
  }
  return results;
});
const badAssets = assets.filter((item) => !item.ok);

await browser.close();
server.close();

const report = { base, errors, failed, badAssets, right: right.frames, left: left.frames, phone: phone.frames };
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length || failed.length || badAssets.length) process.exit(1);
