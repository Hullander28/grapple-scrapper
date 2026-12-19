import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-features";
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

async function clickCanvas(page, x, y) {
  const box = await page.locator("#game").boundingBox();
  if (!box) throw new Error("canvas missing");
  await page.mouse.click(box.x + (x / 1280) * box.width, box.y + (y / 720) * box.height);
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
  return state;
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
  localStorage.removeItem("grapple-scrapper-controls-v1");
});
await desktop.reload({ waitUntil: "networkidle" });
await waitForGame(desktop);

let state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "title") throw new Error(`expected title, got ${state.screen}`);
if (state.save.unlockedStage !== 1 || state.save.bestScore !== 0) {
  throw new Error(`fresh save was not clean: ${JSON.stringify(state.save)}`);
}
await desktop.screenshot({ path: `${out}/desktop-title.png` });

await clickCanvas(desktop, 640, 404);
await desktop.waitForTimeout(120);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "select") throw new Error(`stage select did not open: ${state.screen}`);
await desktop.screenshot({ path: `${out}/desktop-select.png` });
await clickCanvas(desktop, 485, 420);
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen === "play" && state.stage === 2) {
  throw new Error("locked stage 2 started from a fresh save");
}

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.giveScrap(40);
  window.__GS.clearStage();
  window.__GS.finishClear();
  window.__GS.buy(2);
});
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "shop") throw new Error(`expected shop after clear, got ${state.screen}`);
if (!state.save.upgrades.plasma || state.save.unlockedStage < 2 || !state.save.beatenStages.includes(1)) {
  throw new Error(`progress did not unlock or save upgrades: ${JSON.stringify(state.save)}`);
}
if (state.save.bestScore < 40 || state.save.scrap !== 40 - 22 + 12) {
  throw new Error(`score/scrap save mismatch: ${JSON.stringify(state.save)}`);
}

await desktop.reload({ waitUntil: "networkidle" });
await waitForGame(desktop);
state = await desktop.evaluate(() => window.__GS.getState());
if (!state.save.upgrades.plasma || state.save.unlockedStage < 2 || state.save.bestScore < 40 || state.save.scrap !== 30) {
  throw new Error(`save did not persist across reload: ${JSON.stringify(state.save)}`);
}
const stored = await desktop.evaluate(() => JSON.parse(localStorage.getItem("grapple-scrapper-save-v1") || "null"));
if (!stored?.upgrades?.plasma || stored.bestScore < 40) {
  throw new Error(`localStorage save missing: ${JSON.stringify(stored)}`);
}
await desktop.screenshot({ path: `${out}/desktop-title-saved.png` });

await desktop.evaluate(() => window.__GS.openSelect());
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "select") throw new Error("stage select did not reopen");
await desktop.evaluate(() => window.__GS.startStage(2));
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "play" || state.stage !== 2 || !state.save.upgrades.plasma) {
  throw new Error(`unlocked stage 2 did not start with saved gear: ${JSON.stringify({ screen: state.screen, stage: state.stage, save: state.save })}`);
}

await desktop.evaluate(() => {
  window.__GS.openSelect();
  window.__GS.confirmReset();
});
state = await desktop.evaluate(() => window.__GS.getState());
if (!state.resetArmed || state.save.unlockedStage < 2) {
  throw new Error(`reset did not arm first: ${JSON.stringify({ resetArmed: state.resetArmed, save: state.save })}`);
}
await desktop.evaluate(() => window.__GS.confirmReset());
state = await desktop.evaluate(() => window.__GS.getState());
if (state.save.unlockedStage !== 1 || state.save.scrap !== 0 || state.save.bestScore !== 0 || state.save.upgrades.plasma) {
  throw new Error(`confirmed reset did not wipe progress: ${JSON.stringify(state.save)}`);
}

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(2840, 546);
});
await desktop.waitForTimeout(80);
await desktop.evaluate(() => window.__GS.activateCheckpoint());
await desktop.waitForTimeout(40);
state = await desktop.evaluate(() => window.__GS.getState());
if (!state.checkpoint.active || state.checkpointPop <= 0) {
  throw new Error(`checkpoint did not activate: ${JSON.stringify(state.checkpoint)}`);
}
await desktop.screenshot({ path: `${out}/desktop-checkpoint.png` });
await desktop.evaluate(() => {
  window.__GS.hurt();
  window.__GS.killPlayer();
  window.__GS.respawn();
});
await desktop.waitForTimeout(40);
state = await desktop.evaluate(() => window.__GS.getState());
if (Math.abs(state.player.x - 2860) > 8 || state.hp !== 6 || state.player.invuln < 1) {
  throw new Error(`checkpoint respawn failed: ${JSON.stringify({ player: state.player, hp: state.hp })}`);
}

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(90, 546);
});
const boltBefore = await desktop.evaluate(() => window.__GS.getState().pickups.find((item) => !item.taken && item.x < 400));
await desktop.evaluate(() => window.__GS.magnetPull());
await desktop.waitForTimeout(180);
state = await desktop.evaluate(() => window.__GS.getState());
const boltAfter = state.pickups.find((item) => item.x < 420 || item.taken);
if (!boltBefore || (!boltAfter?.taken && !(boltAfter && boltAfter.x < boltBefore.x - 20) && !state.pickups.some((item) => item.pulling))) {
  throw new Error(`magnet pull failed: ${JSON.stringify({ boltBefore, pickups: state.pickups })}`);
}
await desktop.waitForTimeout(500);
state = await desktop.evaluate(() => window.__GS.getState());
if (!state.pickups.some((item) => item.taken) && state.save.scrap < 1) {
  throw new Error(`magnetized bolt never reached the hero: ${JSON.stringify(state.pickups)}`);
}
await desktop.screenshot({ path: `${out}/desktop-magnet.png` });

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(820, 546);
});
await desktop.waitForTimeout(40);
const beforeBlast = await desktop.evaluate(() => window.__GS.getState());
await desktop.evaluate(() => window.__GS.shootBarrel());
await desktop.waitForTimeout(40);
state = await desktop.evaluate(() => window.__GS.getState());
const scout = state.enemyAnim.find((enemy) => enemy.kind === "scout" && enemy.x > 900 && enemy.x < 1100);
if (state.barrels.filter((barrel) => barrel.alive).length >= beforeBlast.barrels.filter((barrel) => barrel.alive).length) {
  throw new Error("shot barrel did not explode");
}
if (state.enemies >= beforeBlast.enemies && scout) {
  throw new Error(`barrel blast did not damage nearby mech: ${JSON.stringify({ before: beforeBlast.enemies, after: state.enemies, scout })}`);
}
if (state.fx.shake < 8 || state.save.scrap < beforeBlast.save.scrap + 3) {
  throw new Error(`barrel blast juice/scrap missing: ${JSON.stringify({ fx: state.fx, scrap: state.save.scrap })}`);
}
await desktop.screenshot({ path: `${out}/desktop-barrel-blast.png` });

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(840, 546);
  window.__GS.grabBarrel();
});
await desktop.waitForTimeout(40);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.holdingBarrel < 0) throw new Error("grapple did not grab a barrel");
await desktop.evaluate(() => window.__GS.flingBarrel());
let exploded = false;
for (let i = 0; i < 30; i++) {
  await desktop.waitForTimeout(50);
  state = await desktop.evaluate(() => window.__GS.getState());
  if (state.holdingBarrel < 0 && state.barrels.some((barrel) => !barrel.alive)) {
    exploded = true;
    break;
  }
}
if (!exploded) throw new Error(`flung barrel did not explode: ${JSON.stringify(state.barrels)}`);
await desktop.screenshot({ path: `${out}/desktop-barrel-fling.png` });

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
});
state = await desktop.evaluate(() => window.__GS.getState());
const enemiesBeforeKick = state.enemies;
await desktop.evaluate(() => {
  window.__GS.forceKick();
  window.__GS.warp(1080, 546);
});
await desktop.waitForTimeout(180);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.hp !== 6) {
  throw new Error(`swing kick still took contact damage: hp ${state.hp}`);
}
if (state.enemies >= enemiesBeforeKick) {
  throw new Error(`swing kick did not scrap the mech: ${JSON.stringify({ enemies: state.enemies, before: enemiesBeforeKick, kick: state.kick, anim: state.enemyAnim, hp: state.hp })}`);
}
await desktop.screenshot({ path: `${out}/desktop-kick.png` });

await desktop.evaluate(() => {
  window.__GS.setScreen("title");
});
await desktop.waitForTimeout(40);

const portrait = await browser.newPage({
  viewport: { width: 412, height: 915 },
  isMobile: true,
  hasTouch: true,
});
attach(portrait);
await portrait.goto(base, { waitUntil: "networkidle" });
await waitForGame(portrait);
await portrait.evaluate(() => {
  localStorage.removeItem("grapple-scrapper-save-v1");
  window.__GS.resetSave();
});
await touchHidden(portrait, "portrait title");
await clickCanvas(portrait, 640, 404);
await portrait.waitForTimeout(120);
state = await portrait.evaluate(() => window.__GS.getState());
if (state.screen !== "select") throw new Error(`portrait stage select failed: ${state.screen}`);
await touchHidden(portrait, "portrait stage select");
await portrait.screenshot({ path: `${out}/portrait-select.png` });
await portrait.evaluate(() => window.__GS.startStage(1));
await portrait.waitForTimeout(200);
await portrait.keyboard.press("Escape");
await portrait.waitForTimeout(80);
state = await portrait.evaluate(() => window.__GS.getState());
if (state.screen !== "pause") throw new Error(`portrait pause failed: ${state.screen}`);
await touchHidden(portrait, "portrait pause");
const portraitFrame = await portrait.evaluate(() => {
  const canvas = document.querySelector("#game").getBoundingClientRect();
  return { top: canvas.top, width: canvas.width, height: canvas.height, layout: document.body.dataset.layout };
});
if (portraitFrame.layout !== "portrait" || Math.abs(portraitFrame.top) > 1 || Math.abs(portraitFrame.width - 412) > 1) {
  throw new Error(`portrait layout drifted: ${JSON.stringify(portraitFrame)}`);
}

const landscape = await browser.newPage({
  viewport: { width: 915, height: 412 },
  isMobile: true,
  hasTouch: true,
});
attach(landscape);
await landscape.goto(base, { waitUntil: "networkidle" });
await waitForGame(landscape);
await touchHidden(landscape, "landscape title");
await landscape.evaluate(() => window.__GS.openSelect());
await landscape.waitForTimeout(80);
await touchHidden(landscape, "landscape stage select");
await landscape.screenshot({ path: `${out}/landscape-select.png` });
await landscape.evaluate(() => window.__GS.startStage(1));
await landscape.waitForTimeout(200);
const landscapeFrame = await landscape.evaluate(() => {
  const canvas = document.querySelector("#game");
  const box = canvas.getBoundingClientRect();
  const ctx = canvas.getContext("2d");
  const hud = ctx.getImageData(40, 18, 8, 8).data;
  return {
    layout: document.body.dataset.layout,
    box: { top: box.top, bottom: box.bottom, left: box.left, right: box.right, width: box.width, height: box.height },
    hud: [hud[0], hud[1], hud[2], hud[3]],
  };
});
if (landscapeFrame.layout !== "landscape") throw new Error(`expected landscape, got ${landscapeFrame.layout}`);
if (landscapeFrame.box.top < -0.5 || landscapeFrame.box.bottom > 412.5 || landscapeFrame.box.left < -0.5 || landscapeFrame.box.right > 915.5) {
  throw new Error(`landscape canvas cropped: ${JSON.stringify(landscapeFrame.box)}`);
}
if (Math.abs(landscapeFrame.box.height - 412) > 1.5) {
  throw new Error(`landscape HUD canvas is not fully fitted: ${JSON.stringify(landscapeFrame.box)}`);
}
if (landscapeFrame.hud[3] < 200) {
  throw new Error(`landscape HUD pixel missing: ${JSON.stringify(landscapeFrame.hud)}`);
}
await landscape.keyboard.press("Escape");
await landscape.waitForTimeout(80);
await touchHidden(landscape, "landscape pause");
await landscape.screenshot({ path: `${out}/landscape-play.png` });

await landscape.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(2840, 546);
  window.__GS.activateCheckpoint();
  window.__GS.killPlayer();
  window.__GS.respawn();
});
state = await landscape.evaluate(() => window.__GS.getState());
if (Math.abs(state.player.x - 2860) > 8 || state.hp !== 6) {
  throw new Error(`landscape checkpoint respawn failed: ${JSON.stringify(state.player)}`);
}

await portrait.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.magnetPull();
  window.__GS.shootBarrel();
  window.__GS.forceKick();
});
await portrait.waitForTimeout(200);
state = await portrait.evaluate(() => window.__GS.getState());
if (state.screen !== "play") throw new Error("portrait tricks left play");

await browser.close();
server.close();

const report = {
  base,
  errors,
  failed,
  save: stored,
  landscape: landscapeFrame.box,
};
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length || failed.length) process.exit(1);
