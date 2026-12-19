import { chromium } from "playwright";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const mount = "/grapple-scrapper";
const out = "/tmp/gs-phone-ui";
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

async function openSelectAndBack(page, label, touch) {
  await page.evaluate(() => {
    window.__GS.setScreen("title");
    window.__GS.openSelect();
  });
  await page.waitForTimeout(80);
  let state = await page.evaluate(() => window.__GS.getState());
  if (state.screen !== "select") throw new Error(`${label} stage select did not open`);
  if (touch) await assertNoKeyboardHints(page, `${label} stage select`);
  await clickCanvas(page, 640, 564);
  await page.waitForTimeout(80);
  state = await page.evaluate(() => window.__GS.getState());
  if (state.screen !== "title") throw new Error(`${label} BACK did not return to title: ${state.screen}`);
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
  await openSelectAndBack(page, name, touch);
  await page.screenshot({ path: `${out}/${name}-title.png` });

  if (touch) {
    await page.evaluate(() => window.__GS.startStage(1));
    await page.waitForTimeout(200);
    await assertNoKeyboardHints(page, `${name} gameplay`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(80);
    let state = await page.evaluate(() => window.__GS.getState());
    if (state.screen !== "pause") throw new Error(`${name} pause did not open`);
    await assertNoKeyboardHints(page, `${name} pause`);
    await page.screenshot({ path: `${out}/${name}-pause.png` });
    await page.evaluate(() => window.__GS.killPlayer());
    await page.waitForTimeout(60);
    state = await page.evaluate(() => window.__GS.getState());
    if (state.screen !== "gameover") throw new Error(`${name} game over did not open`);
    await assertNoKeyboardHints(page, `${name} game over`);
    await page.screenshot({ path: `${out}/${name}-gameover.png` });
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
      const backdrop = getComputedStyle(document.querySelector("#controls-ui")).backgroundColor;
      const ids = ["#stick", "#btn-jump", "#btn-crouch", "#btn-grapple", "#btn-fire", "#btn-pause"];
      const buttons = ids.map((id) => {
        const r = document.querySelector(id).getBoundingClientRect();
        return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      });
      const overlaps = buttons.filter((b) => !(b.right <= panel.left || panel.right <= b.left || b.bottom <= panel.top || panel.bottom <= b.top));
      const canvas = document.querySelector("#game");
      const pixel = canvas.getContext("2d").getImageData(640, 404, 1, 1).data;
      return {
        backdrop,
        overlaps,
        pixel: [pixel[0], pixel[1], pixel[2], pixel[3]],
        panel: { left: panel.left, right: panel.right, top: panel.top, bottom: panel.bottom },
      };
    });
    if (controls.overlaps.length) throw new Error(`landscape controls overlap: ${JSON.stringify(controls)}`);
    if (controls.pixel[1] > 90) throw new Error(`title buttons still visible behind controls: ${JSON.stringify(controls.pixel)}`);
    await page.screenshot({ path: `${out}/landscape-controls.png` });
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
    if (Math.abs(portrait.deckTop - portrait.canvasBottom) > 2) {
      throw new Error(`portrait deck gap: ${JSON.stringify(portrait)}`);
    }
    const top = Math.min(...portrait.rects.filter((rect) => rect.id !== "#btn-pause").map((rect) => rect.top));
    if (top < portrait.deckTop + portrait.deckHeight * 0.35) {
      throw new Error(`portrait controls not in thumb zone: ${JSON.stringify(portrait)}`);
    }
    for (let i = 0; i < portrait.rects.length; i++) {
      for (let j = i + 1; j < portrait.rects.length; j++) {
        const a = portrait.rects[i];
        const b = portrait.rects[j];
        if (!(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) {
          throw new Error(`portrait controls overlap: ${a.id} ${b.id}`);
        }
      }
    }
    await page.screenshot({ path: `${out}/portrait-play.png` });
    await page.evaluate(() => {
      window.__GS.startStage(1);
      window.__GS.clearStage();
      window.__GS.finishClear();
      window.__GS.giveScrap(40);
    });
    await page.waitForTimeout(80);
    const shopDeck = await page.evaluate(() => ({
      hidden: document.querySelector("#menu-deck").hidden,
      buys: [...document.querySelectorAll("#menu-deck [data-menu^=buy-]")].map((button) => button.textContent),
      cont: Boolean(document.querySelector("#menu-deck [data-menu=continue]")),
      hints: window.__GS.getState().hints,
    }));
    if (shopDeck.hidden || shopDeck.buys.length < 7 || !shopDeck.cont) {
      throw new Error(`portrait shop menu deck missing upgrades: ${JSON.stringify(shopDeck)}`);
    }
    if (keyboardHint(shopDeck.hints)) throw new Error(`portrait shop still shows keyboard hints: ${JSON.stringify(shopDeck.hints)}`);
    await page.click("#menu-deck [data-menu=buy-2]");
    await page.waitForTimeout(80);
    const bought = await page.evaluate(() => window.__GS.getState().save.upgrades.plasma);
    if (!bought) throw new Error("portrait shop upgrade button did not buy plasma");
    await page.screenshot({ path: `${out}/portrait-shop.png` });
    await page.evaluate(() => window.__GS.setScreen("title"));
    await page.waitForTimeout(80);
    const menuDeck = await page.evaluate(() => ({
      hidden: document.querySelector("#menu-deck").hidden,
      back: Boolean(document.querySelector("#menu-deck [data-menu=select]")),
    }));
    if (menuDeck.hidden || !menuDeck.back) throw new Error(`portrait title menu deck missing: ${JSON.stringify(menuDeck)}`);
    await page.screenshot({ path: `${out}/portrait-title.png` });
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
