import { Game } from "./game/Game";
import { preventIosGestures } from "./game/phone";

preventIosGestures();

const canvas = document.querySelector<HTMLCanvasElement>("#game");
const touch = document.querySelector<HTMLElement>("#touch");
const controls = document.querySelector<HTMLElement>("#controls-ui");
if (!canvas || !touch || !controls) throw new Error("Missing game root");

const game = new Game(canvas, touch, controls);
void game.start().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : "Failed to start";
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#123";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#fff";
    ctx.font = "24px sans-serif";
    ctx.fillText(message, 40, 80);
  }
  console.error(err);
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => undefined);
  });
}
