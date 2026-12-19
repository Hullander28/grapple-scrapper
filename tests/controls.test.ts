import { describe, expect, it } from "vitest";
import {
  bindGamepad,
  bindKeyboard,
  DEFAULT_CONTROLS,
  loadControls,
  resetControls,
  saveControls,
  sanitizeControls,
} from "../src/game/controls";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

describe("control persistence", () => {
  it("saves a remapped key and restores it", () => {
    const storage = memoryStorage();
    const remapped = bindKeyboard(DEFAULT_CONTROLS, "jump", "KeyQ");
    expect(remapped?.keyboard.jump).toEqual(["KeyQ"]);
    saveControls(remapped!, storage);
    expect(loadControls(storage).keyboard.jump).toEqual(["KeyQ"]);
  });

  it("rejects an empty binding and keeps the previous key", () => {
    expect(bindKeyboard(DEFAULT_CONTROLS, "fire", "")).toBeNull();
    expect(sanitizeControls({ keyboard: { fire: [] } }).keyboard.fire).toEqual(DEFAULT_CONTROLS.keyboard.fire);
  });

  it("saves a moved and resized touch button", () => {
    const storage = memoryStorage();
    const next = sanitizeControls({
      ...DEFAULT_CONTROLS,
      touch: {
        ...DEFAULT_CONTROLS.touch,
        size: 1.25,
        positions: { ...DEFAULT_CONTROLS.touch.positions, jump: { x: 0.4, y: 0.7 } },
      },
    });
    saveControls(next, storage);
    const loaded = loadControls(storage);
    expect(loaded.touch.size).toBe(1.25);
    expect(loaded.touch.positions.jump).toEqual({ x: 0.4, y: 0.7 });
    expect(DEFAULT_CONTROLS.touch.positions.jump.x).toBe(0.48);
  });

  it("resets defaults after a remap and a gamepad bind", () => {
    const storage = memoryStorage();
    const keyed = bindKeyboard(DEFAULT_CONTROLS, "grapple", "KeyG")!;
    const padded = bindGamepad(keyed, "jump", 2)!;
    saveControls(padded, storage);
    const fresh = resetControls(storage);
    expect(fresh.keyboard.grapple).toEqual(DEFAULT_CONTROLS.keyboard.grapple);
    expect(loadControls(storage).gamepad.jump).toEqual(DEFAULT_CONTROLS.gamepad.jump);
  });
});
