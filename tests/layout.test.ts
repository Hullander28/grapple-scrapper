import { describe, expect, it } from "vitest";
import { DEFAULT_CONTROLS } from "../src/game/controls";
import {
  controlsOverlap,
  fitsViewport,
  gameplayTouchVisible,
  placeTouchControls,
  portraitGap,
  viewLayout,
} from "../src/game/layout";

describe("responsive layout", () => {
  it("puts the portrait game on top and the control deck directly beneath it", () => {
    const layout = viewLayout(412, 915);
    expect(layout.mode).toBe("portrait");
    expect(layout.game.y).toBe(0);
    expect(layout.game.w).toBe(412);
    expect(layout.game.h).toBeCloseTo(412 * 9 / 16, 5);
    const placed = placeTouchControls(DEFAULT_CONTROLS, layout);
    const top = Math.min(...placed.map((control) => control.y - control.size / 2));
    expect(portraitGap(layout, top)).toBeGreaterThanOrEqual(0);
    expect(portraitGap(layout, top)).toBeLessThan(28);
    expect(top).toBeGreaterThan(layout.game.h);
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
});
