import { DEFAULT_CONTROLS, type ControlSettings, type TouchId, type TouchPoint } from "./controls";

export type LayoutMode = "desktop" | "portrait" | "landscape";

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ViewLayout {
  mode: LayoutMode;
  width: number;
  height: number;
  game: RectBox;
  deckTop: number;
}

export interface PlacedControl {
  id: TouchId;
  x: number;
  y: number;
  size: number;
}

const TOUCH_IDS: TouchId[] = ["stick", "jump", "crouch", "grapple", "fire", "pause"];

export function layoutMode(width: number, height: number): LayoutMode {
  if (height > width && width <= 720) return "portrait";
  if (width > height && height <= 520) return "landscape";
  return "desktop";
}

export function viewLayout(width: number, height: number): ViewLayout {
  const mode = layoutMode(width, height);
  if (mode === "portrait") {
    const gameH = width * 9 / 16;
    return {
      mode,
      width,
      height,
      game: { x: 0, y: 0, w: width, h: gameH },
      deckTop: gameH,
    };
  }
  if (mode === "landscape") {
    const scale = Math.min(width / 16, height / 9);
    const gameW = 16 * scale;
    const gameH = 9 * scale;
    return {
      mode,
      width,
      height,
      game: { x: (width - gameW) / 2, y: (height - gameH) / 2, w: gameW, h: gameH },
      deckTop: 0,
    };
  }
  const scale = Math.min(width / 16, height / 9);
  const gameW = 16 * scale;
  const gameH = 9 * scale;
  return {
    mode,
    width,
    height,
    game: { x: (width - gameW) / 2, y: (height - gameH) / 2, w: gameW, h: gameH },
    deckTop: 0,
  };
}

export function portraitGap(layout: ViewLayout, controlTop: number): number {
  return controlTop - (layout.game.y + layout.game.h);
}

export function controlsPanelRect(layout: ViewLayout): RectBox {
  if (layout.mode === "landscape") {
    const w = Math.min(520, Math.max(280, layout.game.w - 24));
    const h = Math.min(372, layout.height - 24);
    return {
      x: layout.game.x + (layout.game.w - w) / 2,
      y: (layout.height - h) / 2,
      w,
      h,
    };
  }
  if (layout.mode === "portrait") {
    const w = Math.min(layout.width - 16, layout.game.w - 8);
    const h = Math.max(120, layout.game.h - 8);
    return { x: (layout.width - w) / 2, y: 4, w, h };
  }
  const w = Math.min(560, layout.width - 24);
  const h = Math.min(640, layout.height - 24);
  return { x: (layout.width - w) / 2, y: (layout.height - h) / 2, w, h };
}

export function rectsOverlap(a: RectBox, b: RectBox): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function controlBox(control: PlacedControl): RectBox {
  return {
    x: control.x - control.size / 2,
    y: control.y - control.size / 2,
    w: control.size,
    h: control.size,
  };
}

export function coversViewport(layout: ViewLayout): boolean {
  const game = layout.game;
  return game.x <= 0.5 && game.y <= 0.5 && game.x + game.w >= layout.width - 0.5 && game.y + game.h >= layout.height - 0.5;
}

export function fitsViewport(layout: ViewLayout): boolean {
  const game = layout.game;
  return game.x >= -0.5 && game.y >= -0.5 && game.x + game.w <= layout.width + 0.5 && game.y + game.h <= layout.height + 0.5;
}

export function gameplayTouchVisible(screen: string, showTouch: boolean, preview: boolean): boolean {
  if (preview) return true;
  return showTouch && screen === "play";
}

export function portraitShopCanvasCards(layout: string): boolean {
  return layout !== "portrait";
}

export function touchSizes(mode: LayoutMode, scale: number): Record<TouchId, number> {
  const bases: Record<TouchId, number> = mode === "desktop"
    ? { stick: 148, jump: 92, crouch: 84, grapple: 118, fire: 96, pause: 52 }
    : mode === "portrait"
      ? { stick: 112, jump: 70, crouch: 66, grapple: 74, fire: 70, pause: 46 }
      : { stick: 86, jump: 52, crouch: 50, grapple: 56, fire: 52, pause: 40 };
  return {
    stick: bases.stick * scale,
    jump: bases.jump * scale,
    crouch: bases.crouch * scale,
    grapple: bases.grapple * scale,
    fire: bases.fire * scale,
    pause: bases.pause * scale,
  };
}

export function defaultPoints(mode: LayoutMode, layout: ViewLayout, scale = 1): Record<TouchId, TouchPoint> {
  if (mode === "landscape") return landscapePoints(layout, scale);
  if (mode !== "portrait") return { ...DEFAULT_CONTROLS.touch.positions };
  const sizes = touchSizes(mode, scale);
  const points = {} as Record<TouchId, TouchPoint>;
  const gap = 10;
  const rowH = Math.max(sizes.jump, sizes.crouch, sizes.grapple, sizes.fire);
  const bottomPad = 28;
  const row2Y = layout.height - bottomPad - rowH / 2;
  const row1Y = row2Y - rowH - gap;
  const stickY = (row1Y + row2Y) / 2;
  points.stick = { x: (16 + sizes.stick / 2) / layout.width, y: stickY / layout.height };
  points.pause = {
    x: (layout.width - 14 - sizes.pause / 2) / layout.width,
    y: (layout.deckTop + 14 + sizes.pause / 2) / layout.height,
  };
  const rightWidth = Math.max(sizes.jump, sizes.grapple) + gap + Math.max(sizes.crouch, sizes.fire);
  const rightLeft = layout.width - 16 - rightWidth;
  points.jump = { x: (rightLeft + sizes.jump / 2) / layout.width, y: row1Y / layout.height };
  points.crouch = { x: (layout.width - 16 - sizes.crouch / 2) / layout.width, y: row1Y / layout.height };
  points.grapple = { x: (rightLeft + sizes.grapple / 2) / layout.width, y: row2Y / layout.height };
  points.fire = { x: (layout.width - 16 - sizes.fire / 2) / layout.width, y: row2Y / layout.height };
  return points;
}

function landscapePoints(layout: ViewLayout, scale: number): Record<TouchId, TouchPoint> {
  const sizes = touchSizes("landscape", scale);
  const points = {} as Record<TouchId, TouchPoint>;
  const leftRoom = Math.max(layout.game.x, sizes.stick + 8);
  const rightRoom = Math.max(layout.width - (layout.game.x + layout.game.w), sizes.grapple + 8);
  const stickX = clamp(leftRoom / 2, sizes.stick / 2 + 4, layout.width - sizes.stick / 2 - 4);
  points.stick = {
    x: stickX / layout.width,
    y: (layout.height - sizes.stick / 2 - 14) / layout.height,
  };
  const rightX = clamp(layout.width - rightRoom / 2, sizes.grapple / 2 + 4, layout.width - sizes.grapple / 2 - 4);
  const stack: TouchId[] = ["fire", "grapple", "crouch", "jump"];
  let cursor = layout.height - 10;
  for (const id of stack) {
    cursor -= sizes[id] / 2;
    points[id] = {
      x: clamp(rightX, sizes[id] / 2 + 4, layout.width - sizes[id] / 2 - 4) / layout.width,
      y: cursor / layout.height,
    };
    cursor -= sizes[id] / 2 + 8;
  }
  points.pause = {
    x: clamp(rightX, sizes.pause / 2 + 4, layout.width - sizes.pause / 2 - 4) / layout.width,
    y: (sizes.pause / 2 + 10) / layout.height,
  };
  return points;
}

export function usesDefaultTouch(settings: ControlSettings): boolean {
  return TOUCH_IDS.every((id) => {
    const point = settings.touch.positions[id];
    const base = DEFAULT_CONTROLS.touch.positions[id];
    return Math.abs(point.x - base.x) < 0.001 && Math.abs(point.y - base.y) < 0.001;
  });
}

export function placeTouchControls(settings: ControlSettings, layout: ViewLayout): PlacedControl[] {
  const sizes = touchSizes(layout.mode, settings.touch.size);
  const source = usesDefaultTouch(settings) ? defaultPoints(layout.mode, layout, settings.touch.size) : settings.touch.positions;
  const placed = TOUCH_IDS.map((id) => {
    const point = source[id];
    const x = settings.touch.leftHanded ? 1 - point.x : point.x;
    return {
      id,
      x: x * layout.width,
      y: point.y * layout.height,
      size: sizes[id],
    };
  });
  return separateControls(placed, layout);
}

export function separateControls(controls: PlacedControl[], layout: ViewLayout): PlacedControl[] {
  const next = controls.map((control) => ({ ...control }));
  for (let pass = 0; pass < 8; pass++) {
    for (const control of next) {
      const radius = control.size / 2;
      control.x = clamp(control.x, radius + 4, layout.width - radius - 4);
      control.y = clamp(control.y, radius + 4, layout.height - radius - 4);
    }
    for (let i = 0; i < next.length; i++) {
      for (let j = i + 1; j < next.length; j++) {
        const a = next[i];
        const b = next[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = (a.size + b.size) / 2 + 4;
        const dist = Math.hypot(dx, dy) || 0.01;
        if (dist >= minDist) continue;
        const push = (minDist - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
  return next;
}

export function controlsOverlap(controls: PlacedControl[]): boolean {
  for (let i = 0; i < controls.length; i++) {
    for (let j = i + 1; j < controls.length; j++) {
      const a = controls[i];
      const b = controls[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) < (a.size + b.size) / 2 - 0.5) return true;
    }
  }
  return false;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function applyViewFrame(canvas: HTMLCanvasElement, deck: HTMLElement | null): ViewLayout {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const layout = viewLayout(width, height);
  canvas.style.position = "absolute";
  canvas.style.left = `${layout.game.x}px`;
  canvas.style.top = `${layout.game.y}px`;
  canvas.style.width = `${layout.game.w}px`;
  canvas.style.height = `${layout.game.h}px`;
  canvas.style.margin = "0";
  if (deck) {
    const portrait = layout.mode === "portrait";
    deck.hidden = !portrait;
    deck.style.top = `${layout.deckTop}px`;
    deck.style.height = `${Math.max(0, height - layout.deckTop)}px`;
  }
  document.body.dataset.layout = layout.mode;
  const inset = layout.mode === "landscape" ? layout.game.x + 8 : 12;
  document.documentElement.style.setProperty("--controls-inset", `${inset}px`);
  document.documentElement.style.setProperty("--controls-panel-width", `${controlsPanelRect(layout).w}px`);
  return layout;
}
