export type ActionId = "left" | "right" | "up" | "down" | "jump" | "grapple" | "fire" | "pause";
export type TouchId = "stick" | "jump" | "grapple" | "fire" | "crouch" | "pause";

export interface TouchPoint {
  x: number;
  y: number;
}

export interface ControlSettings {
  keyboard: Record<ActionId, string[]>;
  gamepad: Record<ActionId, number[]>;
  touch: {
    leftHanded: boolean;
    size: number;
    opacity: number;
    positions: Record<TouchId, TouchPoint>;
  };
}

export const ACTIONS: { id: ActionId; label: string }[] = [
  { id: "left", label: "Move Left" },
  { id: "right", label: "Move Right" },
  { id: "up", label: "Aim Up" },
  { id: "down", label: "Crouch / Down" },
  { id: "jump", label: "Jump" },
  { id: "grapple", label: "Grapple" },
  { id: "fire", label: "Fire" },
  { id: "pause", label: "Pause" },
];

const KEY = "grapple-scrapper-controls-v1";

export const DEFAULT_CONTROLS: ControlSettings = {
  keyboard: {
    left: ["ArrowLeft", "KeyA"],
    right: ["ArrowRight", "KeyD"],
    up: ["ArrowUp", "KeyW"],
    down: ["ArrowDown", "KeyS", "KeyV"],
    jump: ["Space", "KeyC"],
    grapple: ["KeyZ", "KeyJ"],
    fire: ["KeyX", "KeyK"],
    pause: ["KeyP", "Escape"],
  },
  gamepad: {
    left: [14],
    right: [15],
    up: [12],
    down: [13, 6],
    jump: [0],
    grapple: [4, 1, 5, 3],
    fire: [2, 7],
    pause: [9],
  },
  touch: {
    leftHanded: false,
    size: 1,
    opacity: 0.92,
    positions: {
      stick: { x: 0.16, y: 0.8 },
      jump: { x: 0.48, y: 0.82 },
      crouch: { x: 0.62, y: 0.82 },
      grapple: { x: 0.76, y: 0.8 },
      fire: { x: 0.9, y: 0.82 },
      pause: { x: 0.9, y: 0.64 },
    },
  },
};

export function cloneControls(settings: ControlSettings = DEFAULT_CONTROLS): ControlSettings {
  return JSON.parse(JSON.stringify(settings)) as ControlSettings;
}

function validCodes(codes: unknown): codes is string[] {
  return Array.isArray(codes) && codes.length > 0 && codes.every((code) => typeof code === "string" && code.length > 0);
}

function validButtons(buttons: unknown): buttons is number[] {
  return Array.isArray(buttons) && buttons.length > 0 && buttons.every((btn) => Number.isInteger(btn) && btn >= 0 && btn <= 16);
}

export function sanitizeControls(raw: unknown): ControlSettings {
  const base = cloneControls();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Partial<ControlSettings>;
  for (const action of ACTIONS) {
    const keys = data.keyboard?.[action.id];
    const pads = data.gamepad?.[action.id];
    if (validCodes(keys)) base.keyboard[action.id] = [...new Set(keys)];
    if (validButtons(pads)) base.gamepad[action.id] = [...new Set(pads)];
  }
  if (data.touch) {
    base.touch.leftHanded = !!data.touch.leftHanded;
    base.touch.size = clamp(Number(data.touch.size) || 1, 0.7, 1.4);
    base.touch.opacity = clamp(Number(data.touch.opacity) || 0.92, 0.35, 1);
    for (const id of Object.keys(base.touch.positions) as TouchId[]) {
      const point = data.touch.positions?.[id];
      if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
        base.touch.positions[id] = { x: clamp(point.x, 0.04, 0.96), y: clamp(point.y, 0.08, 0.94) };
      }
    }
  }
  return base;
}

export function loadControls(storage: Pick<Storage, "getItem"> = localStorage): ControlSettings {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return cloneControls();
    return sanitizeControls(JSON.parse(raw));
  } catch {
    return cloneControls();
  }
}

export function saveControls(settings: ControlSettings, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(KEY, JSON.stringify(sanitizeControls(settings)));
}

export function resetControls(storage: Pick<Storage, "setItem"> = localStorage): ControlSettings {
  const fresh = cloneControls();
  saveControls(fresh, storage);
  return fresh;
}

export function bindKeyboard(settings: ControlSettings, action: ActionId, code: string): ControlSettings | null {
  if (!code) return null;
  const next = cloneControls(settings);
  const previous = settings.keyboard[action][0];
  const owner = ACTIONS.find((item) => item.id !== action && next.keyboard[item.id].includes(code));
  for (const item of ACTIONS) {
    next.keyboard[item.id] = next.keyboard[item.id].filter((bound) => bound !== code);
  }
  next.keyboard[action] = [code];
  if (owner) {
    const kept = next.keyboard[owner.id];
    next.keyboard[owner.id] = kept.length > 0 ? kept : previous ? [previous] : [...settings.keyboard[owner.id]];
  }
  if (ACTIONS.some((item) => next.keyboard[item.id].length === 0)) return null;
  return next;
}

export function bindGamepad(settings: ControlSettings, action: ActionId, button: number): ControlSettings | null {
  if (!Number.isInteger(button) || button < 0) return null;
  const next = cloneControls(settings);
  const previous = settings.gamepad[action][0];
  const owner = ACTIONS.find((item) => item.id !== action && next.gamepad[item.id].includes(button));
  for (const item of ACTIONS) {
    next.gamepad[item.id] = next.gamepad[item.id].filter((bound) => bound !== button);
  }
  next.gamepad[action] = [button];
  if (owner) {
    const kept = next.gamepad[owner.id];
    next.gamepad[owner.id] = kept.length > 0 ? kept : previous != null ? [previous] : [...settings.gamepad[owner.id]];
  }
  if (ACTIONS.some((item) => next.gamepad[item.id].length === 0)) return null;
  return next;
}

export function keyLabel(code: string): string {
  const names: Record<string, string> = {
    ArrowLeft: "LEFT",
    ArrowRight: "RIGHT",
    ArrowUp: "UP",
    ArrowDown: "DOWN",
    Space: "SPACE",
    Escape: "ESC",
    ShiftLeft: "SHIFT",
    ControlLeft: "CTRL",
  };
  if (names[code]) return names[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  return code.toUpperCase();
}

export function padLabel(button: number): string {
  const names = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "BACK", "START", "LS", "RS", "UP", "DOWN", "LEFT", "RIGHT"];
  return names[button] ?? `B${button}`;
}

export function actionHint(settings: ControlSettings, action: ActionId): string {
  return settings.keyboard[action].map(keyLabel).join("/");
}

export function padHint(settings: ControlSettings, action: ActionId): string {
  return settings.gamepad[action].map(padLabel).join("/");
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
