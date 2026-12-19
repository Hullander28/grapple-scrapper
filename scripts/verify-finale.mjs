import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-finale";
fs.mkdirSync(out, { recursive: true });

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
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

function keyboardHint(hints) {
  return (hints ?? []).some((hint) => /SPACE\/C|ESC|ENTER|P\/ESC|Z\/J|UP\/W|DOWN\/S\/V/.test(hint));
}

async function assertNoKeyboardHints(page, label) {
  const state = await page.evaluate(() => window.__GS.getState());
  if (keyboardHint(state.hints)) {
    throw new Error(`${label} still shows keyboard hints: ${JSON.stringify(state.hints)}`);
  }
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

async function checkViewport(name, viewport, touch) {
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

  const assets = await page.evaluate(async () => {
    const names = [
      "./manifest.webmanifest",
      "./sw.js",
      "./icon-192.png",
      "./icon-512.png",
      "./apple-touch-icon.png",
      "./favicon.png",
      "./assets/dreadnought.jpg",
      "./assets/mech_sniper.png",
      "./assets/mech_dreadnought.png",
    ];
    const results = [];
    for (const name of names) {
      const res = await fetch(new URL(name, window.location.href).href);
      results.push({ name, status: res.status, ok: res.ok, type: res.headers.get("content-type") });
    }
    const manifest = await (await fetch(new URL("./manifest.webmanifest", window.location.href))).json();
    return { results, manifest };
  });
  if (assets.results.some((item) => !item.ok)) throw new Error(`${name} asset 404: ${JSON.stringify(assets.results)}`);
  if (assets.manifest.name !== "Grapple Scrapper" || assets.manifest.display !== "standalone") {
    throw new Error(`${name} manifest mismatch: ${JSON.stringify(assets.manifest)}`);
  }

  await page.screenshot({ path: `${out}/${name}-title.png` });
  if (touch) {
    await touchHidden(page, `${name} title`);
    await assertNoKeyboardHints(page, `${name} title`);
  }

  if (name === "portrait") {
    const prompt = await page.evaluate(() => {
      const el = document.querySelector("#rotate-prompt");
      return { hidden: el.hidden, text: el.textContent, rotate: document.body.dataset.rotate };
    });
    if (prompt.hidden || prompt.rotate !== "1" || !prompt.text.includes("Rotate your phone")) {
      throw new Error(`portrait rotate prompt missing: ${JSON.stringify(prompt)}`);
    }
    await page.screenshot({ path: `${out}/portrait-rotate.png` });
    await page.close();
    return;
  }

  if (name === "desktop") {
    await clickCanvas(page, 175, 292);
  } else {
    await page.evaluate(() => window.__GS.startBossRush());
  }
  await page.waitForTimeout(200);
  let state = await page.evaluate(() => window.__GS.getState());
  if (!state.bossRush || state.screen !== "play" || state.boss?.kind !== "core") {
    throw new Error(`${name} boss rush did not start: ${JSON.stringify({ screen: state.screen, rush: state.bossRush, boss: state.boss })}`);
  }
  const t0 = state.bossRushTime;
  await page.waitForTimeout(400);
  state = await page.evaluate(() => window.__GS.getState());
  if (!(state.bossRushTime > t0)) throw new Error(`${name} boss rush timer stalled: ${state.bossRushTime}`);
  await page.evaluate(() => window.__GS.killBoss());
  await page.waitForTimeout(1400);
  state = await page.evaluate(() => window.__GS.getState());
  if (state.bossRushIndex !== 1 || state.boss?.kind !== "furnace") {
    throw new Error(`${name} boss rush did not advance to furnace: ${JSON.stringify({ index: state.bossRushIndex, boss: state.boss, hp: state.hp })}`);
  }
  await page.screenshot({ path: `${out}/${name}-boss-rush.png` });

  if (name === "desktop") {
    await page.evaluate(() => window.__GS.setScreen("title"));
    await clickCanvas(page, 1105, 292);
  } else if (name === "portrait") {
    await page.evaluate(() => window.__GS.setScreen("title"));
    await page.waitForTimeout(80);
    await page.click("#menu-deck [data-menu=hard]");
  } else {
    await page.evaluate(() => window.__GS.toggleHard());
  }
  await page.waitForTimeout(80);
  state = await page.evaluate(() => window.__GS.getState());
  if (!state.save.hardMode) throw new Error(`${name} hard mode did not toggle on`);

  await page.evaluate(() => {
    window.__GS.startStage(1);
    window.__GS.quietEnemies();
  });
  await page.waitForTimeout(80);
  const before = await page.evaluate(() => window.__GS.getState().scrap);
  await page.evaluate(() => {
    const pickup = window.__GS.getState().pickups.find((item) => !item.taken);
    if (pickup) window.__GS.warp(pickup.x - 10, pickup.y - 40);
  });
  await page.waitForTimeout(200);
  state = await page.evaluate(() => window.__GS.getState());
  if (state.scrap < before + 2) throw new Error(`${name} hard mode did not double scrap: ${before} -> ${state.scrap}`);

  await page.evaluate(() => {
    window.__GS.clearStage();
  });
  state = await page.evaluate(() => window.__GS.getState());
  if (!state.save.hardBeatenStages.includes(1)) throw new Error(`${name} hard gold badge missing`);
  await page.evaluate(() => window.__GS.openSelect());
  await page.waitForTimeout(80);
  if (touch) {
    await touchHidden(page, `${name} stage select`);
    await assertNoKeyboardHints(page, `${name} stage select`);
  }
  await page.screenshot({ path: `${out}/${name}-select.png` });
  await clickCanvas(page, 640, 564);
  await page.waitForTimeout(80);
  state = await page.evaluate(() => window.__GS.getState());
  if (state.screen !== "title") throw new Error(`${name} BACK did not return to title: ${state.screen}`);

  await page.evaluate(() => {
    window.__GS.startStage(5);
    window.__GS.quietEnemies();
  });
  await page.waitForTimeout(200);
  state = await page.evaluate(() => window.__GS.getState());
  if (state.stage !== 5 || state.screen !== "play") throw new Error(`${name} stage 5 failed: ${JSON.stringify({ stage: state.stage, screen: state.screen })}`);
  if (!state.enemyAnim.some((enemy) => enemy.kind === "sniper")) throw new Error(`${name} sniper mech missing`);
  if (!state.boss || state.boss.kind !== "dreadnought") throw new Error(`${name} dreadnought boss missing: ${JSON.stringify(state.boss)}`);
  await page.screenshot({ path: `${out}/${name}-stage5.png` });
  await page.evaluate(() => window.__GS.warp(5600, 786));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}-dreadnought.png` });

  await page.evaluate(() => {
    window.__GS.startStage(1);
    window.__GS.quietEnemies();
    window.__GS.ownUpgrade("thrusters");
    window.__GS.ownUpgrade("slam");
    window.__GS.ownUpgrade("shield");
  });
  await page.keyboard.down("Space");
  await page.waitForTimeout(80);
  await page.keyboard.up("Space");
  await page.waitForTimeout(80);
  await page.keyboard.press("Space");
  await page.waitForTimeout(60);
  state = await page.evaluate(() => window.__GS.getState());
  if (state.airJumps !== 0) throw new Error(`${name} double jump did not spend the air jump: ${JSON.stringify({ airJumps: state.airJumps, player: state.player })}`);

  await page.evaluate(() => {
    window.__GS.startStage(1);
    window.__GS.quietEnemies();
    window.__GS.ownUpgrade("slam");
    window.__GS.warp(200, 420);
  });
  await page.waitForTimeout(220);
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(280);
  state = await page.evaluate(() => window.__GS.getState());
  if (!state.player?.onGround) throw new Error(`${name} EMP slam did not land: ${JSON.stringify(state.player)}`);

  await page.evaluate(() => {
    window.__GS.startStage(1);
    window.__GS.quietEnemies();
    window.__GS.ownUpgrade("shield");
  });
  await page.waitForTimeout(40);
  const hp = await page.evaluate(() => window.__GS.getState().hp);
  await page.evaluate(() => window.__GS.hurt());
  state = await page.evaluate(() => window.__GS.getState());
  if (state.hp !== hp || state.shield.ready) throw new Error(`${name} shield did not absorb: ${JSON.stringify({ hp: state.hp, shield: state.shield })}`);
  await page.evaluate(() => window.__GS.hurt());
  state = await page.evaluate(() => window.__GS.getState());
  if (state.hp !== hp) throw new Error(`${name} shield invuln failed: ${state.hp}`);

  await page.evaluate(() => {
    window.__GS.resetSave();
    window.__GS.startStage(1);
    window.__GS.giveScrap(90);
    window.__GS.clearStage();
    window.__GS.finishClear();
  });
  await page.waitForTimeout(80);
  if (name === "portrait") {
    const shop = await page.evaluate(() => ({
      hidden: document.querySelector("#menu-deck").hidden,
      buys: [...document.querySelectorAll("#menu-deck [data-menu^=buy-]")].map((button) => button.textContent),
    }));
    if (shop.hidden || shop.buys.length < 10) throw new Error(`portrait shop missing new upgrades: ${JSON.stringify(shop)}`);
    const thruster = page.locator("#menu-deck [data-menu=buy-6]");
    await thruster.scrollIntoViewIfNeeded();
    await thruster.click();
    await page.waitForTimeout(60);
    const slam = page.locator("#menu-deck [data-menu=buy-7]");
    await slam.scrollIntoViewIfNeeded();
    await slam.click();
    await page.waitForTimeout(60);
    const shield = page.locator("#menu-deck [data-menu=buy-8]");
    await shield.scrollIntoViewIfNeeded();
    await shield.click();
  } else {
    await page.evaluate(() => {
      window.__GS.buy(6);
      window.__GS.buy(7);
      window.__GS.buy(8);
    });
  }
  await page.waitForTimeout(80);
  state = await page.evaluate(() => window.__GS.getState());
  if (!state.save.upgrades.thrusters || !state.save.upgrades.slam || !state.save.upgrades.shield) {
    throw new Error(`${name} shop upgrades failed: ${JSON.stringify(state.save.upgrades)}`);
  }
  await page.screenshot({ path: `${out}/${name}-shop.png` });
  if (touch) {
    await touchHidden(page, `${name} shop`);
    await assertNoKeyboardHints(page, `${name} shop`);
  }

  if (touch) {
    await page.evaluate(() => window.__GS.startStage(1));
    await page.waitForTimeout(160);
    await assertNoKeyboardHints(page, `${name} gameplay`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(80);
    await touchHidden(page, `${name} pause`);
    await assertNoKeyboardHints(page, `${name} pause`);
    await page.evaluate(() => window.__GS.killPlayer());
    await page.waitForTimeout(60);
    await touchHidden(page, `${name} game over`);
    await assertNoKeyboardHints(page, `${name} game over`);
  }

  if (name === "landscape") {
    await page.evaluate(() => {
      window.__GS.setScreen("title");
      window.__GS.openControls("title");
    });
    await page.waitForSelector("#controls-ui:not([hidden])", { timeout: 4000 });
    await page.waitForTimeout(120);
    const controls = await page.evaluate(() => {
      const panel = document.querySelector(".controls-panel").getBoundingClientRect();
      const ids = ["#stick", "#btn-jump", "#btn-crouch", "#btn-grapple", "#btn-fire", "#btn-pause"];
      const buttons = ids.map((id) => {
        const r = document.querySelector(id).getBoundingClientRect();
        return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      });
      const overlaps = buttons.filter((b) => !(b.right <= panel.left || panel.right <= b.left || b.bottom <= panel.top || panel.bottom <= b.top));
      return { overlaps };
    });
    if (controls.overlaps.length) throw new Error(`landscape controls overlap: ${JSON.stringify(controls)}`);
    await page.click("[data-act=back]");
    await page.waitForSelector("#controls-ui", { state: "hidden", timeout: 4000 });
    await page.evaluate(() => window.__GS.startStage(1));
    await page.waitForTimeout(180);
    const frame = await page.evaluate(() => {
      const canvas = document.querySelector("#game");
      const box = canvas.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, height: box.height };
    });
    if (frame.top < -0.5 || frame.bottom > 412.5 || Math.abs(frame.height - 412) > 1.5) {
      throw new Error(`landscape HUD cropped: ${JSON.stringify(frame)}`);
    }
  }

  if (name === "portrait") {
    await page.evaluate(() => window.__GS.startStage(1));
    await page.waitForTimeout(180);
    const portrait = await page.evaluate(() => {
      const canvas = document.querySelector("#game").getBoundingClientRect();
      const deck = document.querySelector("#control-deck").getBoundingClientRect();
      const ids = ["#stick", "#btn-jump", "#btn-crouch", "#btn-grapple", "#btn-fire", "#btn-pause"];
      const rects = ids.map((id) => {
        const r = document.querySelector(id).getBoundingClientRect();
        return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      });
      return { canvasBottom: canvas.bottom, deckTop: deck.top, deckHeight: deck.height, rects };
    });
    const top = Math.min(...portrait.rects.filter((rect) => rect.id !== "#btn-pause").map((rect) => rect.top));
    if (top < portrait.deckTop + portrait.deckHeight * 0.35) {
      throw new Error(`portrait controls not in thumb zone: ${JSON.stringify(portrait)}`);
    }
  }

  await page.close();
}

await checkViewport("desktop", { width: 1280, height: 720 }, false);
await checkViewport("portrait", { width: 412, height: 915 }, true);
await checkViewport("landscape", { width: 915, height: 412 }, true);

await browser.close();
server.close();

const report = { base, errors, failed };
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (errors.length || failed.length) process.exit(1);
