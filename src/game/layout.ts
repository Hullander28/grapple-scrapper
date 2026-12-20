import { DEFAULT_CONTROLS, type ControlSettings, type TouchId, type TouchPoint } from "./controls";

export type LayoutMode = "desktop" | "portrait" | "landscape";

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ViewLayout {
  mode: LayoutMode;
  width: number;
  height: number;
  game: RectBox;
  deckTop: number;
  rotatePrompt: boolean;
  playfield: { w: number; h: number };
}

const NO_INSETS: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 };
let playfield = { w: 1280, h: 720 };

export function currentPlayfield(): { w: number; h: number } {
  return playfield;
}

export function readSafeInsets(): SafeInsets {
  if (typeof document === "undefined") return { ...NO_INSETS };
  const probe = document.getElementById("safe-probe");
  if (!probe) return { ...NO_INSETS };
  const style = getComputedStyle(probe);
  return {
    top: parseFloat(style.paddingTop) || 0,
    right: parseFloat(style.paddingRight) || 0,
    bottom: parseFloat(style.paddingBottom) || 0,
    left: parseFloat(style.paddingLeft) || 0,
  };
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

export function viewLayout(width: number, height: number, insets: SafeInsets = NO_INSETS): ViewLayout {
  const mode = layoutMode(width, height);
  if (mode === "portrait") {
    const gameH = width * 9 / 16;
    return {
      mode,
      width,
      height,
      game: { x: 0, y: 0, w: width, h: gameH },
      deckTop: gameH,
      rotatePrompt: true,
      playfield: { w: 1280, h: 720 },
    };
  }
  if (mode === "landscape") {
    const game = {
      x: insets.left,
      y: insets.top,
      w: Math.max(1, width - insets.left - insets.right),
      h: Math.max(1, height - insets.top - insets.bottom),
    };
    const aspect = game.w / game.h;
    return {
      mode,
      width,
      height,
      game,
      deckTop: 0,
      rotatePrompt: false,
      playfield: { w: Math.max(1280, Math.round(720 * aspect)), h: 720 },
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
    rotatePrompt: false,
    playfield: { w: 1280, h: 720 },
  };
}

export function portraitGap(layout: ViewLayout, controlTop: number): number {
  return controlTop - (layout.game.y + layout.game.h);
}

export function landscapeSideReserve(): number {
  const sizes = touchSizes("landscape", 1);
  return Math.ceil(sizes.crouch + landscapeGap(1) + sizes.grapple + 24);
}

export function controlsPanelRect(layout: ViewLayout): RectBox {
  if (layout.mode === "landscape") {
    const side = landscapeSideReserve();
    const w = Math.min(520, Math.max(240, layout.game.w - side * 2));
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

export function landscapeFitScale(layout: ViewLayout, scale: number): number {
  let fitted = scale;
  for (let i = 0; i < 4; i++) {
    const sizes = touchSizes("landscape", fitted);
    const gap = landscapeGap(fitted);
    const hudBottom = layout.game.y + layout.game.h * (54 / 720);
    const topLimit = hudBottom + sizes.pause + 16;
    const availableH = Math.max(96, layout.game.y + layout.game.h - 8 - topLimit);
    const neededH = sizes.jump + gap + Math.max(sizes.crouch, sizes.grapple) + gap + sizes.fire;
    const side = landscapeSideReserve();
    const neededW = sizes.crouch + gap + sizes.grapple + 24;
    if (neededH <= availableH && neededW <= side) return fitted;
    const shrink = Math.min(availableH / neededH, side / neededW);
    fitted = Math.max(0.72, fitted * Math.min(1, shrink));
  }
  return fitted;
}

function landscapeGap(scale: number): number {
  return Math.max(10, Math.round(12 * scale));
}

export function touchSizes(mode: LayoutMode, scale: number): Record<TouchId, number> {
  const bases: Record<TouchId, number> = mode === "desktop"
    ? { stick: 148, jump: 92, crouch: 84, grapple: 118, fire: 96, pause: 52 }
    : mode === "portrait"
      ? { stick: 112, jump: 70, crouch: 66, grapple: 74, fire: 70, pause: 46 }
      : { stick: 118, jump: 70, crouch: 68, grapple: 84, fire: 80, pause: 46 };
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
  const gap = landscapeGap(scale);
  const points = {} as Record<TouchId, TouchPoint>;
  const left = layout.game.x;
  const right = layout.game.x + layout.game.w;
  const bottom = layout.game.y + layout.game.h;
  const hudBottom = layout.game.y + layout.game.h * (54 / 720);

  points.stick = {
    x: (left + 12 + sizes.stick / 2) / layout.width,
    y: (bottom - 12 - sizes.stick / 2) / layout.height,
  };

  const grappleX = right - 10 - sizes.grapple / 2;
  const fireY = bottom - 10 - sizes.fire / 2;
  const midY = fireY - sizes.fire / 2 - gap - Math.max(sizes.crouch, sizes.grapple) / 2;
  const crouchX = grappleX - sizes.grapple / 2 - gap - sizes.crouch / 2;
  const jumpX = (crouchX + grappleX) / 2;
  const jumpY = midY - Math.max(sizes.crouch, sizes.grapple) / 2 - gap - sizes.jump / 2;
  const fireX = jumpX;

  points.jump = { x: jumpX / layout.width, y: jumpY / layout.height };
  points.crouch = { x: crouchX / layout.width, y: midY / layout.height };
  points.grapple = { x: grappleX / layout.width, y: midY / layout.height };
  points.fire = { x: fireX / layout.width, y: fireY / layout.height };
  points.pause = {
    x: (right - 10 - sizes.pause / 2) / layout.width,
    y: (hudBottom + 8 + sizes.pause / 2) / layout.height,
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

function clampLandscapeControls(controls: PlacedControl[], layout: ViewLayout): PlacedControl[] {
  const hudBottom = layout.game.y + layout.game.h * (54 / 720);
  return controls.map((control) => {
    const radius = control.size / 2;
    return {
      ...control,
      x: clamp(control.x, layout.game.x + radius + 4, layout.game.x + layout.game.w - radius - 4),
      y: clamp(
        control.y,
        Math.max(layout.game.y + radius + 4, control.id === "pause" ? hudBottom + radius + 4 : layout.game.y + radius + 4),
        layout.game.y + layout.game.h - radius - 4,
      ),
    };
  });
}

export function placeTouchControls(settings: ControlSettings, layout: ViewLayout): PlacedControl[] {
  const scale = layout.mode === "landscape" ? landscapeFitScale(layout, settings.touch.size) : settings.touch.size;
  const sizes = touchSizes(layout.mode, scale);
  const source = usesDefaultTouch(settings) ? defaultPoints(layout.mode, layout, scale) : settings.touch.positions;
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
  let separated = separateControls(placed, layout);
  if (layout.mode !== "landscape") return separated;
  separated = clampLandscapeControls(separated, layout);
  separated = separateControls(separated, layout);
  return clampLandscapeControls(separated, layout);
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
        const minDist = (a.size + b.size) / 2 + 8;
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
  const layout = viewLayout(width, height, readSafeInsets());
  playfield = layout.playfield;
  if (canvas.width !== layout.playfield.w || canvas.height !== layout.playfield.h) {
    canvas.width = layout.playfield.w;
    canvas.height = layout.playfield.h;
  }
  canvas.style.position = "absolute";
  canvas.style.left = `${layout.game.x}px`;
  canvas.style.top = `${layout.game.y}px`;
  canvas.style.width = `${layout.game.w}px`;
  canvas.style.height = `${layout.game.h}px`;
  canvas.style.margin = "0";
  if (deck) {
    deck.hidden = true;
    deck.style.top = `${layout.deckTop}px`;
    deck.style.height = `${Math.max(0, height - layout.deckTop)}px`;
  }
  const prompt = document.getElementById("rotate-prompt");
  if (prompt) prompt.hidden = !layout.rotatePrompt;
  document.body.dataset.layout = layout.mode;
  document.body.dataset.rotate = layout.rotatePrompt ? "1" : "0";
  const inset = layout.mode === "landscape" ? layout.game.x + 8 : 12;
  document.documentElement.style.setProperty("--controls-inset", `${inset}px`);
  document.documentElement.style.setProperty("--controls-panel-width", `${controlsPanelRect(layout).w}px`);
  return layout;
}
