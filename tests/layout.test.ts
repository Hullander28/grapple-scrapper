import { describe, expect, it } from "vitest";
import { DEFAULT_CONTROLS } from "../src/game/controls";
import {
  controlsOverlap,
  coversViewport,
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

  it("covers a phone landscape viewport without changing the game aspect", () => {
    const layout = viewLayout(915, 412);
    expect(layout.mode).toBe("landscape");
    expect(coversViewport(layout)).toBe(true);
    expect(layout.game.w / layout.game.h).toBeCloseTo(16 / 9, 5);
    const placed = placeTouchControls(DEFAULT_CONTROLS, layout);
    expect(controlsOverlap(placed)).toBe(false);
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
