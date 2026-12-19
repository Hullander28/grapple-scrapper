import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-polish";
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
  return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
}

async function controlRects(page) {
  return page.evaluate(() => {
    const ids = ["#stick", "#btn-jump", "#btn-crouch", "#btn-grapple", "#btn-fire", "#btn-pause"];
    return ids.map((id) => {
      const r = document.querySelector(id).getBoundingClientRect();
      return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    });
  });
}

function assertNoOverlap(rects, label, width, height) {
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      if (overlaps(rects[i], rects[j])) {
        throw new Error(`${label} controls overlap: ${rects[i].id} ${rects[j].id}`);
      }
    }
    const r = rects[i];
    if (r.width < 28 || r.left < -2 || r.right > width + 2 || r.top < -2 || r.bottom > height + 2) {
      throw new Error(`${label} control offscreen: ${JSON.stringify(r)}`);
    }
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
  window.__GS.startStage(1);
  window.__GS.warp(860, 546);
});
await desktop.waitForTimeout(200);

const walkA = await desktop.evaluate(() => window.__GS.getState().enemyAnim);
await desktop.waitForTimeout(280);
const walkB = await desktop.evaluate(() => window.__GS.getState().enemyAnim);
const scoutA = walkA.find((enemy) => enemy.kind === "scout");
const scoutB = walkB.find((enemy) => enemy.kind === "scout");
if (!scoutA || !scoutB || scoutB.walk === scoutA.walk) {
  throw new Error(`scout walk did not advance: ${JSON.stringify({ scoutA, scoutB })}`);
}
await desktop.screenshot({ path: `${out}/desktop-walk.png` });

await desktop.evaluate(() => window.__GS.hitNearest());
await desktop.waitForTimeout(30);
let state = await desktop.evaluate(() => window.__GS.getState());
if (state.fx.flashes < 1 || state.fx.shake <= 0 || state.fx.particles < 1 || state.fx.debris < 1) {
  throw new Error(`hit juice missing: ${JSON.stringify(state.fx)}`);
}
await desktop.screenshot({ path: `${out}/desktop-hit.png` });

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.warp(2100, 546);
});
await desktop.waitForTimeout(120);
await desktop.evaluate(() => window.__GS.ripNearestShield());
await desktop.waitForTimeout(40);
state = await desktop.evaluate(() => window.__GS.getState());
const riot = state.enemyAnim.find((enemy) => enemy.kind === "riot");
if (!riot || riot.shielded || state.fx.shake < 8 || state.fx.particles < 4) {
  throw new Error(`shield rip juice missing: ${JSON.stringify({ riot, fx: state.fx })}`);
}
await desktop.screenshot({ path: `${out}/desktop-rip.png` });

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.warp(2860, 360);
});
await desktop.waitForTimeout(220);
const hoverA = await desktop.evaluate(() => window.__GS.getState().enemyAnim.find((enemy) => enemy.kind === "hover"));
await desktop.waitForTimeout(180);
const hoverB = await desktop.evaluate(() => window.__GS.getState().enemyAnim.find((enemy) => enemy.kind === "hover"));
if (!hoverA || !hoverB || hoverB.phase === hoverA.phase) {
  throw new Error(`hover anim did not advance: ${JSON.stringify({ hoverA, hoverB })}`);
}
await desktop.screenshot({ path: `${out}/desktop-hover.png` });

await desktop.evaluate(() => {
  window.__GS.startStage(3);
  window.__GS.warp(5280, 786);
});
await desktop.waitForTimeout(200);
const bossA = await desktop.evaluate(() => window.__GS.getState().boss);
let bossB = bossA;
let sawTelegraph = false;
let sawSlam = false;
for (let i = 0; i < 40; i++) {
  await desktop.waitForTimeout(80);
  bossB = await desktop.evaluate(() => window.__GS.getState().boss);
  if (bossB?.telegraph > 0.2) sawTelegraph = true;
  if (bossB?.slamWarn > 0.2 || bossB?.recoil > 0.1) sawSlam = true;
  if (sawTelegraph && sawSlam) break;
}
if (!bossA?.alive || !bossB?.alive) throw new Error(`boss missing: ${JSON.stringify({ bossA, bossB })}`);
if (!sawTelegraph) throw new Error(`boss telegraph never lit: ${JSON.stringify(bossB)}`);
await desktop.screenshot({ path: `${out}/desktop-boss.png` });

const desktopBox = await desktop.locator("#game").boundingBox();
if (!desktopBox || Math.abs(desktopBox.width - 1280) > 2 || Math.abs(desktopBox.height - 720) > 2) {
  throw new Error(`desktop canvas framing failed: ${JSON.stringify(desktopBox)}`);
}

const portrait = await browser.newPage({
  viewport: { width: 412, height: 915 },
  isMobile: true,
  hasTouch: true,
});
attach(portrait);
await portrait.goto(base, { waitUntil: "networkidle" });
await waitForGame(portrait);
await portrait.evaluate(() => localStorage.removeItem("grapple-scrapper-controls-v1"));
await portrait.reload({ waitUntil: "networkidle" });
await waitForGame(portrait);
const portraitTitleTouch = await portrait.evaluate(() => ({
  screen: window.__GS.getState().screen,
  hidden: document.querySelector("#touch").hidden,
}));
if (portraitTitleTouch.screen !== "title" || !portraitTitleTouch.hidden) {
  throw new Error(`portrait title still shows touch controls: ${JSON.stringify(portraitTitleTouch)}`);
}
await portrait.evaluate(() => window.__GS.startStage(1));
await portrait.waitForTimeout(300);
const portraitFrame = await portrait.evaluate(() => {
  const canvas = document.querySelector("#game").getBoundingClientRect();
  const deck = document.querySelector("#control-deck");
  const deckBox = deck.getBoundingClientRect();
  return {
    layout: document.body.dataset.layout,
    canvas: { top: canvas.top, bottom: canvas.bottom, width: canvas.width, height: canvas.height, left: canvas.left },
    deckHidden: deck.hidden,
    deckTop: deckBox.top,
    deckHeight: deckBox.height,
  };
});
if (portraitFrame.layout !== "portrait") throw new Error(`expected portrait layout, got ${portraitFrame.layout}`);
if (portraitFrame.deckHidden || Math.abs(portraitFrame.canvas.top) > 1 || Math.abs(portraitFrame.canvas.width - 412) > 1) {
  throw new Error(`portrait canvas framing failed: ${JSON.stringify(portraitFrame)}`);
}
if (Math.abs(portraitFrame.canvas.height / portraitFrame.canvas.width - 9 / 16) > 0.01) {
  throw new Error(`portrait canvas distorted: ${JSON.stringify(portraitFrame.canvas)}`);
}
const portraitControls = await controlRects(portrait);
assertNoOverlap(portraitControls, "portrait", 412, 915);
const thumbControls = portraitControls.filter((rect) => rect.id !== "#btn-pause");
const controlTop = Math.min(...thumbControls.map((rect) => rect.top));
const controlBottom = Math.max(...portraitControls.map((rect) => rect.bottom));
const gap = controlTop - portraitFrame.canvas.bottom;
const deckHeight = portraitFrame.deckHeight;
if (controlTop < portraitFrame.deckTop + deckHeight * 0.35) {
  throw new Error(`portrait controls are not in the thumb zone: ${JSON.stringify({ portraitFrame, controlTop })}`);
}
if (controlBottom > 915 - 8) throw new Error(`portrait controls spill off the bottom: ${controlBottom}`);
if (Math.abs(portraitFrame.deckTop - portraitFrame.canvas.bottom) > 2) {
  throw new Error(`portrait deck is not flush under the canvas: ${JSON.stringify(portraitFrame)}`);
}
const portraitPixel = await portrait.evaluate(() => {
  const canvas = document.querySelector("#game").getBoundingClientRect();
  const sample = document.elementFromPoint(206, canvas.bottom + 4);
  return { id: sample?.id ?? "", tag: sample?.tagName ?? "" };
});
if (portraitPixel.id !== "control-deck" && portraitPixel.id !== "touch") {
  throw new Error(`portrait gap is not the control deck: ${JSON.stringify(portraitPixel)}`);
}
await portrait.screenshot({ path: `${out}/portrait.png` });

await portrait.evaluate(() => window.__GS.openControls("pause"));
await portrait.waitForSelector("#controls-ui:not([hidden])", { timeout: 4000 });
await portrait.click("[data-size='1.22']");
await portrait.waitForTimeout(80);
const portraitLarge = await controlRects(portrait);
assertNoOverlap(portraitLarge, "portrait large", 412, 915);
await portrait.click("#hand-toggle");
await portrait.waitForTimeout(80);
assertNoOverlap(await controlRects(portrait), "portrait swapped", 412, 915);
await portrait.click("[data-act=reset]");
await portrait.click("[data-act=back]");
await portrait.evaluate(() => window.__GS.openControls("pause"));
await portrait.waitForSelector("#controls-ui:not([hidden])", { timeout: 4000 });
const portraitCustomizer = await portrait.evaluate(() => {
  const panel = document.querySelector(".controls-panel").getBoundingClientRect();
  const ids = ["[data-size='0.78']", "[data-size='1']", "[data-size='1.22']", "#touch-size", "#touch-opacity", "#hand-toggle"];
  return ids.map((id) => {
    const r = document.querySelector(id).getBoundingClientRect();
    return { id, top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, panelBottom: panel.bottom };
  });
});
for (const item of portraitCustomizer) {
  if (item.height < 8 || item.top < 0 || item.bottom > 915 || item.left < 0 || item.right > 412 || item.bottom > item.panelBottom + 1) {
    throw new Error(`portrait customizer clipped: ${JSON.stringify(item)}`);
  }
}
await portrait.screenshot({ path: `${out}/portrait-controls.png` });
await portrait.click("[data-size='1.22']");
await portrait.click("[data-act=back]");

const landscape = await browser.newPage({
  viewport: { width: 915, height: 412 },
  isMobile: true,
  hasTouch: true,
});
attach(landscape);
await landscape.goto(base, { waitUntil: "networkidle" });
await waitForGame(landscape);
await landscape.evaluate(() => localStorage.removeItem("grapple-scrapper-controls-v1"));
await landscape.reload({ waitUntil: "networkidle" });
await waitForGame(landscape);
const landscapeTitleTouch = await landscape.evaluate(() => ({
  screen: window.__GS.getState().screen,
  hidden: document.querySelector("#touch").hidden,
  touchVisible: window.__GS.getState().touchVisible,
}));
if (landscapeTitleTouch.screen !== "title" || !landscapeTitleTouch.hidden || landscapeTitleTouch.touchVisible) {
  throw new Error(`landscape title still shows touch controls: ${JSON.stringify(landscapeTitleTouch)}`);
}
await landscape.evaluate(() => window.__GS.startStage(1));
await landscape.waitForTimeout(300);
const landscapeFrame = await landscape.evaluate(() => {
  const canvas = document.querySelector("#game").getBoundingClientRect();
  return {
    layout: document.body.dataset.layout,
    canvas: { left: canvas.left, top: canvas.top, right: canvas.right, bottom: canvas.bottom, width: canvas.width, height: canvas.height },
    deckHidden: document.querySelector("#control-deck").hidden,
  };
});
if (landscapeFrame.layout !== "landscape") throw new Error(`expected landscape layout, got ${landscapeFrame.layout}`);
if (!landscapeFrame.deckHidden) throw new Error("landscape control deck should stay hidden");
if (landscapeFrame.canvas.top < -0.5 || landscapeFrame.canvas.bottom > 412.5 || landscapeFrame.canvas.left < -0.5 || landscapeFrame.canvas.right > 915.5) {
  throw new Error(`landscape canvas is cropped: ${JSON.stringify(landscapeFrame.canvas)}`);
}
if (Math.abs(landscapeFrame.canvas.height - 412) > 1.5) {
  throw new Error(`landscape canvas is not height-fitted: ${JSON.stringify(landscapeFrame.canvas)}`);
}
if (Math.abs(landscapeFrame.canvas.width / landscapeFrame.canvas.height - 16 / 9) > 0.01) {
  throw new Error(`landscape canvas distorted: ${JSON.stringify(landscapeFrame.canvas)}`);
}
const landscapePlayTouch = await landscape.evaluate(() => ({
  hidden: document.querySelector("#touch").hidden,
  touchVisible: window.__GS.getState().touchVisible,
}));
if (landscapePlayTouch.hidden || !landscapePlayTouch.touchVisible) {
  throw new Error(`landscape gameplay hid touch controls: ${JSON.stringify(landscapePlayTouch)}`);
}
const landscapeControls = await controlRects(landscape);
assertNoOverlap(landscapeControls, "landscape", 915, 412);
for (const control of landscapeControls) {
  if (control.top < 0 || control.bottom > 412 || control.left < 0 || control.right > 915) {
    throw new Error(`landscape control offscreen: ${JSON.stringify(control)}`);
  }
}
await landscape.screenshot({ path: `${out}/landscape.png` });
await landscape.keyboard.press("Escape");
await landscape.waitForTimeout(80);
const landscapePauseTouch = await landscape.evaluate(() => ({
  screen: window.__GS.getState().screen,
  hidden: document.querySelector("#touch").hidden,
}));
if (landscapePauseTouch.screen !== "pause" || !landscapePauseTouch.hidden) {
  throw new Error(`pause still shows touch controls: ${JSON.stringify(landscapePauseTouch)}`);
}
await landscape.evaluate(() => window.__GS.startStage(1));
await landscape.waitForTimeout(80);

await landscape.evaluate(() => window.__GS.openControls("pause"));
await landscape.waitForSelector("#controls-ui:not([hidden])", { timeout: 4000 });
await landscape.click("[data-size='1.22']");
await landscape.waitForTimeout(80);
assertNoOverlap(await controlRects(landscape), "landscape large", 915, 412);
await landscape.click("#hand-toggle");
await landscape.waitForTimeout(80);
assertNoOverlap(await controlRects(landscape), "landscape swapped", 915, 412);
await landscape.click("[data-act=reset]");
await landscape.click("[data-act=save]");
await landscape.waitForSelector("#controls-ui", { state: "hidden", timeout: 4000 });
await landscape.evaluate(() => window.__GS.startStage(1));
await landscape.waitForTimeout(80);
assertNoOverlap(await controlRects(landscape), "landscape reset", 915, 412);
await landscape.screenshot({ path: `${out}/landscape-controls.png` });

await portrait.evaluate(() => window.__GS.startStage(1));
await portrait.waitForTimeout(180);
const walkPortrait = await portrait.evaluate(() => window.__GS.getState().enemyAnim);
await portrait.waitForTimeout(240);
const walkPortraitB = await portrait.evaluate(() => window.__GS.getState().enemyAnim);
if (!walkPortrait[0] || (walkPortraitB[0].walk === walkPortrait[0].walk && walkPortraitB[0].phase === walkPortrait[0].phase)) {
  throw new Error(`portrait enemy animation stalled: ${JSON.stringify({ walkPortrait, walkPortraitB })}`);
}

await browser.close();
server.close();

const report = {
  base,
  errors,
  failed,
  portraitGap: gap,
  scoutWalk: [scoutA.walk, scoutB.walk],
  boss: bossB,
};
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length || failed.length) process.exit(1);
