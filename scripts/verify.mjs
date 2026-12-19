import { chromium } from "playwright";
import fs from "node:fs";

const out = "/tmp/gs-shots";
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const errors = [];

async function attach(page) {
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`page: ${err.message}`));
}

async function waitForGame(page) {
  await page.waitForFunction(() => window.__GS && window.__GS.getState, null, { timeout: 15000 });
  await page.waitForTimeout(400);
}

const desktop = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await attach(desktop);
await desktop.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await waitForGame(desktop);
await desktop.screenshot({ path: `${out}/01-title.png` });

await desktop.keyboard.press("Enter");
await desktop.waitForTimeout(500);
let state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "play") throw new Error(`expected play, got ${state.screen}`);
await desktop.screenshot({ path: `${out}/02-stage1.png` });

await desktop.evaluate(() => window.__GS.warp(500, 546));
await desktop.waitForTimeout(80);
await desktop.keyboard.down("ArrowUp");
await desktop.keyboard.down("KeyZ");
await desktop.waitForTimeout(320);
state = await desktop.evaluate(() => window.__GS.getState());
await desktop.screenshot({ path: `${out}/03-grapple.png` });
const grappleAfterFire = state.grapple;
if (grappleAfterFire !== "swing") throw new Error(`expected swing, got ${grappleAfterFire}`);

await desktop.keyboard.up("ArrowUp");
await desktop.keyboard.down("ArrowRight");
let released = false;
for (let i = 0; i < 50; i++) {
  await desktop.waitForTimeout(30);
  state = await desktop.evaluate(() => window.__GS.getState());
  if (!released && state.grapple === "swing" && state.player.x > 700 && state.player.vx > 60) {
    await desktop.screenshot({ path: `${out}/04-swing.png` });
    await desktop.keyboard.up("KeyZ");
    released = true;
  }
  if (released && state.player.onGround) break;
}
await desktop.keyboard.up("ArrowRight");
await desktop.waitForTimeout(200);
state = await desktop.evaluate(() => window.__GS.getState());
if (!released || state.player.x < 720 || !state.player.onGround) {
  throw new Error(`gap cross failed: released=${released} x=${state.player?.x} ground=${state.player?.onGround}`);
}

// Fire blaster
await desktop.keyboard.press("KeyX");
await desktop.waitForTimeout(250);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "play" || !state.player?.onGround || state.player.x < 720) {
  throw new Error(`combat pose failed: screen=${state.screen} x=${state.player?.x} ground=${state.player?.onGround} hp=${state.hp}`);
}
await desktop.screenshot({ path: `${out}/05-combat.png` });

// Magnet rip on the riot mech
await desktop.evaluate(() => window.__GS.startStage(1));
await desktop.waitForTimeout(200);
await desktop.evaluate(() => window.__GS.warp(3480, 486));
await desktop.waitForTimeout(120);
await desktop.keyboard.down("ArrowRight");
await desktop.keyboard.down("KeyZ");
await desktop.waitForTimeout(280);
await desktop.keyboard.up("KeyZ");
await desktop.keyboard.up("ArrowRight");
await desktop.waitForTimeout(220);
state = await desktop.evaluate(() => window.__GS.getState());
await desktop.screenshot({ path: `${out}/05b-rip.png` });
if (!state.player || state.screen !== "play" || !state.player.holdingScrap) {
  throw new Error(`rip failed: screen=${state.screen} hold=${state.player?.holdingScrap} x=${state.player?.x}`);
}

// Pause
await desktop.keyboard.press("KeyP");
await desktop.waitForTimeout(200);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "pause") throw new Error(`expected pause, got ${state.screen}`);
await desktop.screenshot({ path: `${out}/06-pause.png` });
await desktop.keyboard.press("KeyP");
await desktop.waitForTimeout(150);

// Shop flow
await desktop.evaluate(() => {
  window.__GS.giveScrap(80);
  window.__GS.clearStage();
  window.__GS.finishClear();
});
await desktop.waitForTimeout(300);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "shop") throw new Error(`expected shop, got ${state.screen}`);
await desktop.screenshot({ path: `${out}/07-shop.png` });
await desktop.evaluate(() => window.__GS.buy(0));
await desktop.waitForTimeout(150);
await desktop.screenshot({ path: `${out}/08-shop-bought.png` });
await desktop.keyboard.press("Enter");
await desktop.waitForTimeout(400);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "play" || state.stage !== 2) {
  throw new Error(`expected stage 2 play, got ${state.screen} stage ${state.stage}`);
}
await desktop.screenshot({ path: `${out}/09-stage2.png` });

// Stage 3 and boss presence
await desktop.evaluate(() => window.__GS.startStage(3));
await desktop.waitForTimeout(300);
await desktop.evaluate(() => {
  const s = window.__GS.getState();
  if (!s.boss) throw new Error("boss missing");
});
await desktop.screenshot({ path: `${out}/10-stage3.png` });
await desktop.evaluate(() => window.__GS.warp(5120, 786));
await desktop.waitForTimeout(700);
state = await desktop.evaluate(() => window.__GS.getState());
if (!state.boss?.alive) throw new Error("boss not alive in arena");
await desktop.screenshot({ path: `${out}/10b-boss.png` });

// Mobile
const mobile = await browser.newPage({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
});
await attach(mobile);
await mobile.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await waitForGame(mobile);
await mobile.evaluate(() => {
  window.__GS.startStage(1);
});
await mobile.waitForTimeout(400);
const touchVisible = await mobile.evaluate(() => {
  const el = document.querySelector("#touch");
  return el && !el.hidden;
});
await mobile.screenshot({ path: `${out}/11-mobile.png` });
const mobileOverlap = await mobile.evaluate(() => {
  const g = document.querySelector("#btn-grapple")?.getBoundingClientRect();
  const f = document.querySelector("#btn-fire")?.getBoundingClientRect();
  if (!g || !f) return true;
  return !(g.right <= f.left || f.right <= g.left || g.bottom <= f.top || f.bottom <= g.top);
});
if (mobileOverlap) throw new Error("mobile grapple and fire buttons overlap");

const portrait = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});
await attach(portrait);
await portrait.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
await waitForGame(portrait);
await portrait.evaluate(() => window.__GS.startStage(1));
await portrait.waitForTimeout(400);
await portrait.screenshot({ path: `${out}/12-portrait.png` });

await browser.close();

const report = {
  errors,
  grappleAfterFire,
  touchVisible,
  shots: fs.readdirSync(out),
};
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length) process.exit(1);
if (!touchVisible) process.exit(2);
