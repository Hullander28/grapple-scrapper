import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-difficulty";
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

function keyboardHint(hints) {
  return (hints ?? []).some((hint) => /SPACE\/C|ESC|ENTER|P\/ESC|Z\/J|UP\/W|DOWN\/S\/V/.test(hint));
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"],
});

async function openViewport(name, viewport, touch) {
  const page = await browser.newPage({
    viewport,
    isMobile: touch,
    hasTouch: touch,
  });
  attach(page);
  await page.goto(base, { waitUntil: "networkidle" });
  await waitForGame(page);
  await page.reload({ waitUntil: "networkidle" });
  await waitForGame(page);
  await page.evaluate(() => {
    localStorage.removeItem("grapple-scrapper-save-v1");
    window.__GS.resetSave();
  });
  return page;
}

const desktop = await openViewport("desktop", { width: 1280, height: 720 }, false);
await desktop.evaluate(() => window.__GS.startStage(1));
await desktop.waitForTimeout(180);
await desktop.keyboard.down("ArrowRight");
await desktop.waitForTimeout(1600);
await desktop.keyboard.up("ArrowRight");
let state = await desktop.evaluate(() => window.__GS.getState());
if (!state.hints.some((hint) => hint.includes("GRAPPLE"))) {
  throw new Error(`desktop grapple tip missing: ${JSON.stringify(state.hints)}`);
}
await desktop.screenshot({ path: `${out}/desktop-tip.png` });

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(500, 546);
});
await desktop.keyboard.down("ArrowRight");
await desktop.waitForTimeout(180);
await desktop.keyboard.down("Space");
await desktop.waitForTimeout(420);
await desktop.keyboard.up("Space");
await desktop.waitForTimeout(420);
await desktop.keyboard.up("ArrowRight");
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "play" || state.player.x < 700 || !state.player.onGround) {
  throw new Error(`desktop running jump missed the first gap: ${JSON.stringify(state.player)}`);
}
await desktop.screenshot({ path: `${out}/desktop-gap.png` });

await desktop.evaluate(() => {
  window.__GS.warp(640, 820);
});
await desktop.waitForTimeout(400);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "play" || state.player.y > 700) {
  throw new Error(`stage 1 fall was not recovered: ${JSON.stringify({ screen: state.screen, player: state.player })}`);
}

const portrait = await openViewport("portrait", { width: 412, height: 915 }, true);
await portrait.evaluate(() => window.__GS.startStage(1));
await portrait.waitForTimeout(200);
const stick = await portrait.locator("#stick").boundingBox();
const jump = await portrait.locator("#btn-jump").boundingBox();
if (!stick || !jump) throw new Error("portrait controls missing");
await portrait.mouse.move(stick.x + stick.width * 0.86, stick.y + stick.height / 2);
await portrait.mouse.down();
await portrait.waitForTimeout(780);
await portrait.mouse.up();
await portrait.touchscreen.tap(jump.x + jump.width / 2, jump.y + jump.height / 2);
await portrait.waitForTimeout(700);
state = await portrait.evaluate(() => window.__GS.getState());
if (state.player.x > 430 && keyboardHint(state.hints)) {
  throw new Error(`portrait tip used keyboard keys: ${JSON.stringify(state.hints)}`);
}
if (state.screen !== "play" || state.player.x < 700 || !state.player.onGround) {
  await portrait.evaluate(() => window.__GS.warp(500, 546));
  await portrait.mouse.move(stick.x + stick.width * 0.86, stick.y + stick.height / 2);
  await portrait.mouse.down();
  await portrait.waitForTimeout(220);
  await portrait.touchscreen.tap(jump.x + jump.width / 2, jump.y + jump.height / 2);
  await portrait.waitForTimeout(780);
  await portrait.mouse.up();
  state = await portrait.evaluate(() => window.__GS.getState());
}
if (state.screen !== "play" || state.player.x < 700 || !state.player.onGround) {
  throw new Error(`portrait first gap was not crossed: ${JSON.stringify(state.player)}`);
}
await portrait.screenshot({ path: `${out}/portrait-gap.png` });

await portrait.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.clearStage();
  window.__GS.finishClear();
});
await portrait.waitForTimeout(120);
const shop = await portrait.evaluate(() => {
  const canvas = document.querySelector("#game");
  const ctx = canvas.getContext("2d");
  const sample = (x, y) => [...ctx.getImageData(x, y, 1, 1).data];
  return {
    layout: document.body.dataset.layout,
    buys: document.querySelectorAll("#menu-deck [data-menu^=buy-]").length,
    card: sample(80, 180),
    title: sample(640, 50),
  };
});
if (shop.layout !== "portrait" || shop.buys < 7) {
  throw new Error(`portrait shop deck missing: ${JSON.stringify(shop)}`);
}
if (shop.card[0] > 40 && shop.card[1] > 40 && shop.card[2] < 80) {
  throw new Error(`portrait shop still draws canvas cards: ${JSON.stringify(shop.card)}`);
}
await portrait.screenshot({ path: `${out}/portrait-shop.png` });

const landscape = await openViewport("landscape", { width: 915, height: 412 }, true);
await landscape.evaluate(() => window.__GS.startStage(1));
await landscape.waitForTimeout(200);
const landStick = await landscape.locator("#stick").boundingBox();
const landJump = await landscape.locator("#btn-jump").boundingBox();
if (!landStick || !landJump) throw new Error("landscape controls missing");
await landscape.mouse.move(landStick.x + landStick.width * 0.86, landStick.y + landStick.height / 2);
await landscape.mouse.down();
await landscape.waitForTimeout(780);
await landscape.mouse.up();
await landscape.touchscreen.tap(landJump.x + landJump.width / 2, landJump.y + landJump.height / 2);
await landscape.waitForTimeout(700);
state = await landscape.evaluate(() => window.__GS.getState());
if (state.screen !== "play" || state.player.x < 700 || !state.player.onGround) {
  await landscape.evaluate(() => window.__GS.warp(500, 546));
  await landscape.mouse.move(landStick.x + landStick.width * 0.86, landStick.y + landStick.height / 2);
  await landscape.mouse.down();
  await landscape.waitForTimeout(220);
  await landscape.touchscreen.tap(landJump.x + landJump.width / 2, landJump.y + landJump.height / 2);
  await landscape.waitForTimeout(780);
  await landscape.mouse.up();
  state = await landscape.evaluate(() => window.__GS.getState());
}
if (state.screen !== "play" || state.player.x < 700 || !state.player.onGround) {
  throw new Error(`landscape first gap was not crossed: ${JSON.stringify(state.player)}`);
}
if (keyboardHint(state.hints)) {
  throw new Error(`landscape still shows keyboard hints: ${JSON.stringify(state.hints)}`);
}
await landscape.screenshot({ path: `${out}/landscape-gap.png` });

await browser.close();
server.close();

const report = { base, errors, failed };
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length || failed.length) process.exit(1);
