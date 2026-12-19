import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-crouch-controls";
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

async function openControlsFromTitle(page) {
  await clickCanvas(page, 640, 516);
  await page.waitForSelector("#controls-ui:not([hidden])", { timeout: 4000 });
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
await desktop.evaluate(() => localStorage.removeItem("grapple-scrapper-controls-v1"));
await desktop.reload({ waitUntil: "networkidle" });
await waitForGame(desktop);
await desktop.screenshot({ path: `${out}/title.png` });

await openControlsFromTitle(desktop);
await desktop.screenshot({ path: `${out}/controls-title.png` });
await desktop.click("[data-tab=keys]");
await desktop.click("[data-bind=jump]");
await desktop.keyboard.press("KeyQ");
await desktop.waitForTimeout(80);
const jumpLabel = await desktop.locator("[data-bind=jump] strong").innerText();
if (!jumpLabel.includes("Q")) throw new Error(`jump remap did not show Q: ${jumpLabel}`);
await desktop.click("[data-act=save]");
await desktop.waitForSelector("#controls-ui", { state: "hidden", timeout: 4000 });

await desktop.reload({ waitUntil: "networkidle" });
await waitForGame(desktop);
let saved = await desktop.evaluate(() => JSON.parse(localStorage.getItem("grapple-scrapper-controls-v1")));
if (!saved?.keyboard?.jump?.includes("KeyQ")) throw new Error(`remap did not persist: ${JSON.stringify(saved)}`);

await openControlsFromTitle(desktop);
await desktop.click("[data-act=reset]");
await desktop.waitForTimeout(80);
saved = await desktop.evaluate(() => JSON.parse(localStorage.getItem("grapple-scrapper-controls-v1")));
if (saved?.keyboard?.jump?.includes("KeyQ") || !saved?.keyboard?.jump?.includes("Space")) {
  throw new Error(`reset did not restore jump: ${JSON.stringify(saved?.keyboard?.jump)}`);
}
await desktop.click("[data-act=back]");
await desktop.waitForSelector("#controls-ui", { state: "hidden", timeout: 4000 });

await openControlsFromTitle(desktop);
const jumpBefore = await desktop.locator("#btn-jump").boundingBox();
if (!jumpBefore) throw new Error("jump touch button missing in controls preview");
await desktop.mouse.move(jumpBefore.x + jumpBefore.width / 2, jumpBefore.y + jumpBefore.height / 2);
await desktop.mouse.down();
await desktop.mouse.move(jumpBefore.x + jumpBefore.width / 2 - 80, jumpBefore.y + jumpBefore.height / 2 - 40, { steps: 8 });
await desktop.mouse.up();
await desktop.click("[data-size='1.22']");
await desktop.waitForTimeout(80);
const jumpAfter = await desktop.locator("#btn-jump").boundingBox();
if (!jumpAfter || jumpAfter.width <= jumpBefore.width + 4) {
  throw new Error(`touch resize failed: before ${jumpBefore.width} after ${jumpAfter?.width}`);
}
if (Math.abs(jumpAfter.x - jumpBefore.x) < 20) throw new Error("touch button did not move");
await desktop.screenshot({ path: `${out}/controls-touch.png` });
await desktop.click("[data-act=save]");
await desktop.waitForSelector("#controls-ui", { state: "hidden", timeout: 4000 });

await desktop.reload({ waitUntil: "networkidle" });
await waitForGame(desktop);
saved = await desktop.evaluate(() => JSON.parse(localStorage.getItem("grapple-scrapper-controls-v1")));
if (saved?.touch?.size !== 1.22) throw new Error(`touch size did not persist: ${saved?.touch?.size}`);
if (Math.abs((saved?.touch?.positions?.jump?.x ?? 0.5) - 0.5) < 0.02) {
  throw new Error(`touch move did not persist: ${JSON.stringify(saved?.touch?.positions?.jump)}`);
}

await openControlsFromTitle(desktop);
await desktop.click("[data-act=reset]");
await desktop.click("[data-act=back]");
await desktop.waitForTimeout(80);
saved = await desktop.evaluate(() => JSON.parse(localStorage.getItem("grapple-scrapper-controls-v1")));
if (saved?.touch?.size !== 1 || Math.abs(saved.touch.positions.jump.x - 0.48) > 0.001) {
  throw new Error(`reset did not restore touch defaults: ${JSON.stringify(saved?.touch)}`);
}

await desktop.keyboard.press("Enter");
await desktop.waitForTimeout(300);
let state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "play") throw new Error(`expected play, got ${state.screen}`);
await desktop.keyboard.press("KeyP");
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "pause") throw new Error(`expected pause, got ${state.screen}`);
await clickCanvas(desktop, 640, 366);
await desktop.waitForSelector("#controls-ui:not([hidden])", { timeout: 4000 });
await desktop.screenshot({ path: `${out}/controls-pause.png` });
await desktop.click("[data-act=back]");
await desktop.waitForSelector("#controls-ui", { state: "hidden", timeout: 4000 });
state = await desktop.evaluate(() => window.__GS.getState());
if (state.screen !== "pause") throw new Error(`controls back did not return to pause: ${state.screen}`);
await desktop.keyboard.press("KeyP");
await desktop.waitForTimeout(120);

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(220, 546);
});
await desktop.waitForTimeout(120);
await desktop.keyboard.down("ArrowDown");
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (!state.player.crouching || state.player.h !== 40 || state.hurtbox.h !== 40) {
  throw new Error(`crouch did not lower hurtbox: ${JSON.stringify(state.player)} ${JSON.stringify(state.hurtbox)}`);
}
await desktop.screenshot({ path: `${out}/crouch.png` });
const feet = state.player.y + state.player.h;
const shotY = feet - 54 - 5;
const hpBefore = state.hp;
await desktop.evaluate(({ shotY }) => {
  window.__GS.quietEnemies();
  window.__GS.spawnShot(360, shotY, -220, 0);
}, { shotY });
await desktop.waitForTimeout(700);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.hp !== hpBefore) throw new Error(`crouch did not duck the mid shot: hp ${state.hp} hurtbox ${JSON.stringify(state.hurtbox)}`);
await desktop.keyboard.up("ArrowDown");
await desktop.waitForTimeout(80);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.player.crouching || state.player.h !== 74) throw new Error("hero did not stand after releasing crouch");
await desktop.evaluate(({ shotY }) => {
  window.__GS.quietEnemies();
  window.__GS.spawnShot(360, shotY, -220, 0);
}, { shotY });
await desktop.waitForTimeout(700);
state = await desktop.evaluate(() => window.__GS.getState());
if (state.hp >= hpBefore) {
  await desktop.waitForTimeout(400);
  await desktop.evaluate(({ shotY }) => {
    window.__GS.quietEnemies();
    window.__GS.spawnShot(360, shotY, -220, 0);
  }, { shotY });
  await desktop.waitForTimeout(700);
  state = await desktop.evaluate(() => window.__GS.getState());
}
if (state.hp >= hpBefore) throw new Error(`standing hero was not hit by the mid shot: hp ${state.hp}`);

await desktop.evaluate(() => {
  window.__GS.startStage(1);
  window.__GS.quietEnemies();
  window.__GS.warp(220, 546);
});
await desktop.waitForTimeout(80);
await desktop.keyboard.down("KeyS");
await desktop.waitForTimeout(60);
await desktop.keyboard.press("KeyX");
await desktop.waitForTimeout(40);
state = await desktop.evaluate(() => window.__GS.getState());
const friendly = state.shots.find((shot) => shot.friendly);
if (!state.player.crouching || !friendly || friendly.y > state.player.y + 24) {
  throw new Error(`crouch fire was not low: ${JSON.stringify({ player: state.player, friendly })}`);
}
await desktop.keyboard.up("KeyS");

const mobile = await browser.newPage({
  viewport: { width: 844, height: 390 },
  isMobile: true,
  hasTouch: true,
});
attach(mobile);
await mobile.goto(base, { waitUntil: "networkidle" });
await waitForGame(mobile);
await mobile.evaluate(() => localStorage.removeItem("grapple-scrapper-controls-v1"));
await mobile.reload({ waitUntil: "networkidle" });
await waitForGame(mobile);
await clickCanvas(mobile, 640, 516);
await mobile.waitForSelector("#controls-ui:not([hidden])", { timeout: 4000 });
await mobile.screenshot({ path: `${out}/mobile-controls-title.png` });
const mobileLayout = await mobile.evaluate(() => {
  const ids = ["#stick", "#btn-jump", "#btn-crouch", "#btn-grapple", "#btn-fire", "#btn-pause"];
  return {
    hidden: document.querySelector("#touch")?.hidden ?? true,
    rects: ids.map((id) => {
      const r = document.querySelector(id).getBoundingClientRect();
      return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width };
    }),
  };
});
if (mobileLayout.hidden || mobileLayout.rects.some((r) => r.width < 36)) {
  throw new Error(`mobile controls missing: ${JSON.stringify(mobileLayout)}`);
}
for (let i = 0; i < mobileLayout.rects.length; i++) {
  for (let j = i + 1; j < mobileLayout.rects.length; j++) {
    if (overlaps(mobileLayout.rects[i], mobileLayout.rects[j])) {
      throw new Error(`mobile buttons overlap: ${mobileLayout.rects[i].id} ${mobileLayout.rects[j].id}`);
    }
  }
}
await mobile.click("[data-tab=keys]");
await mobile.click("[data-bind=fire]");
await mobile.keyboard.press("KeyF");
await mobile.click("[data-act=save]");
await mobile.waitForSelector("#controls-ui", { state: "hidden", timeout: 4000 });
await mobile.reload({ waitUntil: "networkidle" });
await waitForGame(mobile);
saved = await mobile.evaluate(() => JSON.parse(localStorage.getItem("grapple-scrapper-controls-v1")));
if (!saved?.keyboard?.fire?.includes("KeyF")) throw new Error(`phone remap did not persist: ${JSON.stringify(saved?.keyboard?.fire)}`);

await mobile.evaluate(() => window.__GS.startStage(1));
await mobile.waitForTimeout(250);
const crouchBox = await mobile.locator("#btn-crouch").boundingBox();
if (!crouchBox) throw new Error("phone crouch button missing");
await mobile.touchscreen.tap(crouchBox.x + crouchBox.width / 2, crouchBox.y + crouchBox.height / 2);
await mobile.waitForTimeout(40);
await mobile.locator("#btn-crouch").dispatchEvent("pointerdown");
await mobile.waitForTimeout(80);
state = await mobile.evaluate(() => window.__GS.getState());
if (!state.player?.crouching) throw new Error(`phone crouch button failed: ${JSON.stringify(state.player)}`);
await mobile.locator("#btn-crouch").dispatchEvent("pointerup");
await mobile.screenshot({ path: `${out}/mobile-crouch.png` });

await mobile.evaluate(() => window.__GS.openControls("pause"));
await mobile.waitForSelector("#controls-ui:not([hidden])", { timeout: 4000 });
await mobile.click("[data-act=reset]");
await mobile.click("[data-act=back]");
saved = await mobile.evaluate(() => JSON.parse(localStorage.getItem("grapple-scrapper-controls-v1")));
if (saved?.keyboard?.fire?.includes("KeyF") || !saved?.keyboard?.fire?.includes("KeyX")) {
  throw new Error(`phone reset failed: ${JSON.stringify(saved?.keyboard?.fire)}`);
}
await mobile.screenshot({ path: `${out}/mobile-pause-controls.png` });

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
  const ids = ["#stick", "#btn-jump", "#btn-crouch", "#btn-grapple", "#btn-fire", "#btn-pause"];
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
await clickCanvas(portrait, 640, 516);
// title click may miss if stage already started; open from pause instead
await portrait.evaluate(() => {
  window.__GS.setScreen("pause");
  window.__GS.openControls("pause");
});
await portrait.waitForSelector("#controls-ui:not([hidden])", { timeout: 4000 });
await portrait.screenshot({ path: `${out}/portrait-controls.png` });

await browser.close();
server.close();

const report = { base, errors, failed };
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length || failed.length) process.exit(1);
