import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-campaign";
fs.mkdirSync(out, { recursive: true });

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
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

async function touchHidden(page, label) {
  const state = await page.evaluate(() => ({
    screen: window.__GS.getState().screen,
    hidden: document.querySelector("#touch").hidden,
    touchVisible: window.__GS.getState().touchVisible,
  }));
  if (!state.hidden || state.touchVisible) {
    throw new Error(`${label} still shows touch controls: ${JSON.stringify(state)}`);
  }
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
  localStorage.removeItem("grapple-scrapper-save-v1");
  window.__GS.resetSave();
});
await desktop.screenshot({ path: `${out}/desktop-title.png` });

const assets = await desktop.evaluate(async () => {
  const names = ["foundry.jpg", "mech_flame.png", "mech_furnace.png"];
  const results = [];
  for (const name of names) {
    const res = await fetch(new URL(`./assets/${name}`, window.location.href).href);
    results.push({ name, status: res.status, ok: res.ok });
  }
  return results;
});
if (assets.some((item) => !item.ok)) throw new Error(`new assets failed: ${JSON.stringify(assets)}`);

await desktop.evaluate(() => {
  window.__GS.setVolumes(0.35, 0.55);
  window.__GS.openAudio("title");
});
let state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "audio" || Math.abs(state.save.musicVolume - 0.35) > 0.001 || Math.abs(state.audio.sfxVolume - 0.55) > 0.001) {
  throw new Error(`audio volumes did not apply: ${JSON.stringify({ screen: state.screen, save: state.save, audio: state.audio })}`);
}
await desktop.screenshot({ path: `${out}/desktop-audio.png` });
await desktop.keyboard.press("Enter");
await desktop.reload({ waitUntil: "networkidle" });
await waitForGame(desktop);
state = await desktop.evaluate(() => window.__GS.getState());
if (Math.abs(state.save.musicVolume - 0.35) > 0.001 || Math.abs(state.save.sfxVolume - 0.55) > 0.001) {
  throw new Error(`volumes did not persist: ${JSON.stringify(state.save)}`);
}

await desktop.evaluate(() => window.__GS.startStage(1));
await desktop.waitForTimeout(120);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.audio.state !== "running" || state.audio.master <= 0 || !state.audio.music) {
  throw new Error(`stage music did not start: ${JSON.stringify(state.audio)}`);
}
await desktop.evaluate(() => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
  document.dispatchEvent(new Event("visibilitychange"));
});
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.audio.state !== "suspended" || state.audio.music || state.audio.master > 0.001 || state.audio.voices !== 0) {
  throw new Error(`hide did not stop music and sfx: ${JSON.stringify(state.audio)}`);
}
await desktop.evaluate(() => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => false });
  document.dispatchEvent(new Event("visibilitychange"));
});
await desktop.waitForTimeout(120);

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(860, 546);
  window.__GS.fire();
});
await desktop.waitForTimeout(180);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.barrels[0]?.alive) {
  throw new Error(`standing shot missed barrel: ${JSON.stringify({ barrel: state.barrels[0], shots: state.shots, player: state.player })}`);
}
await desktop.screenshot({ path: `${out}/desktop-barrel-stand.png` });

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.collectCache();
});
state = await desktop.evaluate(() => window.__GS.getState());
if (state.secretsFound < 1 || !state.caches.some((cache) => cache.taken)) {
  throw new Error(`secret cache did not collect: ${JSON.stringify(state.caches)}`);
}

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.hitNearest();
  window.__GS.kickNearest();
});
await desktop.waitForTimeout(40);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.combo.count < 1 && state.combo.max < 1) {
  throw new Error(`combo did not start: ${JSON.stringify(state.combo)}`);
}

await desktop.evaluate(() => {
  window.__GS.startStage(4);
  window.__GS.quietEnemies();
});
await desktop.waitForTimeout(200);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.stage !== 4 || state.screen !== "play") throw new Error(`stage 4 failed to load: ${JSON.stringify({ stage: state.stage, screen: state.screen })}`);
if (!state.enemyAnim.some((enemy) => enemy.kind === "flame")) throw new Error("flamethrower mech missing");
if (!state.boss || state.boss.plates !== 0) throw new Error(`furnace boss missing: ${JSON.stringify(state.boss)}`);
await desktop.screenshot({ path: `${out}/desktop-stage4.png` });
await desktop.evaluate(() => window.__GS.warp(5400, 786));
await desktop.waitForTimeout(300);
await desktop.screenshot({ path: `${out}/desktop-furnace.png` });

await desktop.evaluate(() => {
  window.__GS.startStage(4);
  window.__GS.clearStage();
});
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "clear" || !state.save.stageRanks["4"]) {
  throw new Error(`stage clear rank missing: ${JSON.stringify({ screen: state.screen, ranks: state.save.stageRanks })}`);
}
await desktop.screenshot({ path: `${out}/desktop-clear.png` });
await desktop.evaluate(() => window.__GS.finishClear());

await desktop.evaluate(() => window.__GS.startEndless());
await desktop.waitForTimeout(200);
state = await desktop.evaluate(() => window.__GS.getState());
if (!state.endless || state.endlessWave < 1 || state.enemies < 1) {
  throw new Error(`endless mode failed: ${JSON.stringify({ endless: state.endless, wave: state.endlessWave, enemies: state.enemies })}`);
}
await desktop.screenshot({ path: `${out}/desktop-endless.png` });
await desktop.evaluate(() => {
  window.__GS.killWave();
});
await desktop.waitForTimeout(1600);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.endlessWave < 2) throw new Error(`endless wave did not advance: ${state.endlessWave}`);
await desktop.evaluate(() => window.__GS.killPlayer());
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "gameover" || state.save.endlessBestWave < 2) {
  throw new Error(`endless bests did not persist: ${JSON.stringify({ screen: state.screen, save: state.save })}`);
}
await desktop.screenshot({ path: `${out}/desktop-endless-over.png` });

const portrait = await browser.newPage({
  viewport: { width: 412, height: 915 },
  isMobile: true,
  hasTouch: true,
});
attach(portrait);
await portrait.goto(base, { waitUntil: "networkidle" });
await waitForGame(portrait);
await touchHidden(portrait, "portrait title");
await portrait.evaluate(() => window.__GS.openSelect());
await portrait.waitForTimeout(80);
await touchHidden(portrait, "portrait stage select");
await portrait.evaluate(() => window.__GS.startStage(4));
await portrait.waitForTimeout(200);
await portrait.keyboard.press("Escape");
await portrait.waitForTimeout(80);
await touchHidden(portrait, "portrait pause");
await portrait.evaluate(() => {
  window.__GS.setScreen("clear");
});
await portrait.waitForTimeout(40);
await touchHidden(portrait, "portrait stage clear");
await portrait.evaluate(() => window.__GS.startEndless());
await portrait.waitForTimeout(160);
state = await portrait.evaluate(() => window.__GS.getState());
if (!state.endless || state.screen !== "play") throw new Error("portrait endless failed");
await portrait.screenshot({ path: `${out}/portrait-endless.png` });

const landscape = await browser.newPage({
  viewport: { width: 915, height: 412 },
  isMobile: true,
  hasTouch: true,
});
attach(landscape);
await landscape.goto(base, { waitUntil: "networkidle" });
await waitForGame(landscape);
await touchHidden(landscape, "landscape title");
await landscape.evaluate(() => window.__GS.openAudio("title"));
await landscape.waitForTimeout(60);
await touchHidden(landscape, "landscape audio");
await landscape.evaluate(() => window.__GS.startStage(4));
await landscape.waitForTimeout(220);
const landscapeFrame = await landscape.evaluate(() => {
  const canvas = document.querySelector("#game");
  const box = canvas.getBoundingClientRect();
  const hud = canvas.getContext("2d").getImageData(40, 18, 8, 8).data;
  return {
    layout: document.body.dataset.layout,
    box: { top: box.top, bottom: box.bottom, height: box.height, width: box.width },
    hud: [hud[0], hud[1], hud[2], hud[3]],
    stage: window.__GS.getState().stage,
  };
});
if (landscapeFrame.layout !== "landscape" || landscapeFrame.stage !== 4) {
  throw new Error(`landscape stage 4 failed: ${JSON.stringify(landscapeFrame)}`);
}
if (landscapeFrame.box.top < -0.5 || landscapeFrame.box.bottom > 412.5 || Math.abs(landscapeFrame.box.height - 412) > 1.5) {
  throw new Error(`landscape HUD cropped: ${JSON.stringify(landscapeFrame.box)}`);
}
if (landscapeFrame.hud[3] < 200) throw new Error(`landscape HUD missing: ${JSON.stringify(landscapeFrame.hud)}`);
await landscape.keyboard.press("Escape");
await landscape.waitForTimeout(60);
await touchHidden(landscape, "landscape pause");
await landscape.evaluate(() => window.__GS.startEndless());
await landscape.waitForTimeout(160);
await landscape.screenshot({ path: `${out}/landscape-endless.png` });
await landscape.evaluate(() => window.__GS.killPlayer());
await landscape.waitForTimeout(40);
await touchHidden(landscape, "landscape game over");

await browser.close();
server.close();

const report = { base, errors, failed, assets, landscape: landscapeFrame.box };
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length || failed.length) process.exit(1);
