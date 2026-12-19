import { describe, expect, it } from "vitest";
import { DEFAULT_CONTROLS } from "../src/game/controls";
import {
  controlBox,
  controlsOverlap,
  controlsPanelRect,
  fitsViewport,
  gameplayTouchVisible,
  placeTouchControls,
  rectsOverlap,
  viewLayout,
} from "../src/game/layout";
import { hintHasKeyboardKeys, menuHint, stageSelectBackHit } from "../src/game/menus";

describe("responsive layout", () => {
  it("puts the portrait game on top and the control deck directly beneath it", () => {
    const layout = viewLayout(412, 915);
    expect(layout.mode).toBe("portrait");
    expect(layout.game.y).toBe(0);
    expect(layout.game.w).toBe(412);
    expect(layout.game.h).toBeCloseTo(412 * 9 / 16, 5);
    const placed = placeTouchControls(DEFAULT_CONTROLS, layout);
    const thumbs = placed.filter((control) => control.id !== "pause");
    const top = Math.min(...thumbs.map((control) => control.y - control.size / 2));
    const bottom = Math.max(...placed.map((control) => control.y + control.size / 2));
    const deckHeight = layout.height - layout.deckTop;
    expect(top).toBeGreaterThan(layout.deckTop + deckHeight * 0.35);
    expect(bottom).toBeLessThanOrEqual(layout.height - 12);
    expect(placed.every((control) => control.y - control.size / 2 >= layout.deckTop)).toBe(true);
    expect(controlsOverlap(placed)).toBe(false);
  });

  it("fits the whole phone landscape game and HUD inside the screen", () => {
    const layout = viewLayout(915, 412);
    expect(layout.mode).toBe("landscape");
    expect(fitsViewport(layout)).toBe(true);
    expect(layout.game.y).toBeGreaterThanOrEqual(0);
    expect(layout.game.y + layout.game.h).toBeLessThanOrEqual(412);
    expect(layout.game.h).toBeCloseTo(412, 5);
    expect(layout.game.w / layout.game.h).toBeCloseTo(16 / 9, 5);
    const placed = placeTouchControls(DEFAULT_CONTROLS, layout);
    expect(controlsOverlap(placed)).toBe(false);
    for (const control of placed) {
      expect(control.x - control.size / 2).toBeGreaterThanOrEqual(0);
      expect(control.x + control.size / 2).toBeLessThanOrEqual(915);
      expect(control.y - control.size / 2).toBeGreaterThanOrEqual(0);
      expect(control.y + control.size / 2).toBeLessThanOrEqual(412);
    }
  });

  it("shows gameplay touch controls only during play or customizer preview", () => {
    expect(gameplayTouchVisible("title", true, false)).toBe(false);
    expect(gameplayTouchVisible("pause", true, false)).toBe(false);
    expect(gameplayTouchVisible("shop", true, false)).toBe(false);
    expect(gameplayTouchVisible("select", true, false)).toBe(false);
    expect(gameplayTouchVisible("gameover", true, false)).toBe(false);
    expect(gameplayTouchVisible("victory", true, false)).toBe(false);
    expect(gameplayTouchVisible("clear", true, false)).toBe(false);
    expect(gameplayTouchVisible("audio", true, false)).toBe(false);
    expect(gameplayTouchVisible("play", true, false)).toBe(true);
    expect(gameplayTouchVisible("controls", true, true)).toBe(true);
  });

  it("keeps a desktop 16:9 frame fully visible", () => {
    const layout = viewLayout(1280, 720);
    expect(layout.mode).toBe("desktop");
    expect(layout.game.w).toBe(1280);
    expect(layout.game.h).toBe(720);
    expect(controlsOverlap(placeTouchControls(DEFAULT_CONTROLS, layout))).toBe(false);
  });

  it("keeps large portrait and landscape buttons from overlapping", () => {
    const portrait = viewLayout(412, 915);
    const landscape = viewLayout(915, 412);
    const large = {
      ...DEFAULT_CONTROLS,
      touch: { ...DEFAULT_CONTROLS.touch, size: 1.4 },
    };
    expect(controlsOverlap(placeTouchControls(large, portrait))).toBe(false);
    expect(controlsOverlap(placeTouchControls(large, landscape))).toBe(false);
  });

  it("separates overlapping custom touch buttons", () => {
    const layout = viewLayout(412, 915);
    const custom = {
      ...DEFAULT_CONTROLS,
      touch: {
        ...DEFAULT_CONTROLS.touch,
        positions: {
          ...DEFAULT_CONTROLS.touch.positions,
          jump: { x: 0.5, y: 0.7 },
          crouch: { x: 0.51, y: 0.7 },
        },
      },
    };
    expect(controlsOverlap(placeTouchControls(custom, layout))).toBe(false);
  });

  it("hits the Stage Select BACK button", () => {
    expect(stageSelectBackHit(640, 564)).toBe(true);
    expect(stageSelectBackHit(640, 420)).toBe(false);
    expect(stageSelectBackHit(200, 564)).toBe(false);
  });

  it("switches keyboard hints off on touch menus and gameplay", () => {
    const labels = {
      left: "LEFT",
      right: "RIGHT",
      up: "UP/W",
      down: "DOWN/S/V",
      jump: "SPACE/C",
      grapple: "Z/J",
      fire: "X/K",
      pause: "P/ESC",
    };
    expect(hintHasKeyboardKeys(menuHint("play", false, labels))).toBe(true);
    expect(menuHint("play", true, labels)).toBeNull();
    expect(hintHasKeyboardKeys(menuHint("select", false, labels))).toBe(true);
    expect(hintHasKeyboardKeys(menuHint("select", true, labels))).toBe(false);
    expect(hintHasKeyboardKeys(menuHint("pause", true, labels))).toBe(false);
    expect(hintHasKeyboardKeys(menuHint("gameover", true, labels))).toBe(false);
    expect(menuHint("gameover", false, labels)).toContain("ESC");
  });

  it("keeps landscape Controls panel clear of the side touch buttons", () => {
    const layout = viewLayout(915, 412);
    const panel = controlsPanelRect(layout);
    const placed = placeTouchControls(DEFAULT_CONTROLS, layout);
    for (const control of placed) {
      expect(rectsOverlap(controlBox(control), panel)).toBe(false);
    }
    const large = placeTouchControls({
      ...DEFAULT_CONTROLS,
      touch: { ...DEFAULT_CONTROLS.touch, size: 1.4 },
    }, layout);
    for (const control of large) {
      expect(rectsOverlap(controlBox(control), panel)).toBe(false);
    }
  });
});
