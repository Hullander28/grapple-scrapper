import { describe, expect, it } from "vitest";
import { DEFAULT_CONTROLS } from "../src/game/controls";
import { cableReachesHook, hookCable } from "../src/game/cables";
import {
  controlBox,
  controlsOverlap,
  controlsPanelRect,
  coversViewport,
  fitsViewport,
  gameplayTouchVisible,
  placeTouchControls,
  rectsOverlap,
  viewLayout,
} from "../src/game/layout";
import { landscapePlayfield, shouldShowRotatePrompt } from "../src/game/phone";
import {
  AUDIO_BACK_LANDSCAPE,
  AUDIO_SOUND_LANDSCAPE,
  hitRect,
  hintHasKeyboardKeys,
  menuHint,
  pauseButtons,
  SHOP_CONTINUE_LANDSCAPE,
  stageCardRectFor,
  stageSelectBackHit,
  stageSelectBackRect,
  stageSelectResetRect,
  TITLE_LANDSCAPE,
  VICTORY_SELECT_LANDSCAPE,
  VICTORY_TITLE_LANDSCAPE,
} from "../src/game/menus";
import { BOSS_RUSH_ARENAS, ENDLESS_ARENA, STAGES } from "../src/game/levels";

describe("responsive layout", () => {
  it("asks a phone held upright to rotate instead of playing in portrait", () => {
    const layout = viewLayout(390, 844);
    expect(layout.mode).toBe("portrait");
    expect(layout.rotatePrompt).toBe(true);
    expect(shouldShowRotatePrompt(390, 844)).toBe(true);
    expect(shouldShowRotatePrompt(844, 390)).toBe(false);
  });

  it("fills phone landscape screens without cropping the playfield", () => {
    for (const [width, height] of [[915, 412], [844, 390], [932, 430]] as const) {
      const layout = viewLayout(width, height);
      expect(layout.mode).toBe("landscape");
      expect(layout.rotatePrompt).toBe(false);
      expect(coversViewport(layout)).toBe(true);
      expect(fitsViewport(layout)).toBe(true);
      expect(layout.game.w).toBe(width);
      expect(layout.game.h).toBe(height);
      expect(layout.playfield).toEqual(landscapePlayfield(width, height));
      const placed = placeTouchControls(DEFAULT_CONTROLS, layout);
      expect(controlsOverlap(placed)).toBe(false);
      const hud = { x: layout.game.x, y: layout.game.y, w: layout.game.w, h: layout.game.h * (54 / 720) };
      for (const control of placed) {
        expect(control.x - control.size / 2).toBeGreaterThanOrEqual(layout.game.x - 0.5);
        expect(control.x + control.size / 2).toBeLessThanOrEqual(layout.game.x + layout.game.w + 0.5);
        expect(control.y - control.size / 2).toBeGreaterThanOrEqual(layout.game.y - 0.5);
        expect(control.y + control.size / 2).toBeLessThanOrEqual(layout.game.y + layout.game.h + 0.5);
        expect(rectsOverlap(controlBox(control), hud)).toBe(false);
      }
    }
  });

  it("keeps landscape play inside iPhone safe-area insets", () => {
    const layout = viewLayout(844, 390, { top: 0, right: 47, bottom: 21, left: 47 });
    expect(layout.game.x).toBe(47);
    expect(layout.game.y).toBe(0);
    expect(layout.game.w).toBe(844 - 94);
    expect(layout.game.h).toBe(390 - 21);
    const placed = placeTouchControls(DEFAULT_CONTROLS, layout);
    for (const control of placed) {
      expect(control.x - control.size / 2).toBeGreaterThanOrEqual(layout.game.x - 0.5);
      expect(control.x + control.size / 2).toBeLessThanOrEqual(layout.game.x + layout.game.w + 0.5);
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
    expect(portrait.rotatePrompt).toBe(true);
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

  it("hangs every crane hook from a cable that reaches the overhead rail", () => {
    const cable = hookCable(690, 340, 0);
    expect(cable.top).toBe(64);
    expect(cableReachesHook(cable, 340)).toBe(true);
    expect(cable.length).toBeGreaterThan(200);
    const highHook = hookCable(520, 180, 180);
    expect(highHook.top).toBeLessThan(180);
    expect(cableReachesHook(highHook, 180)).toBe(true);
    for (const stage of [...STAGES, ENDLESS_ARENA, ...BOSS_RUSH_ARENAS]) {
      expect(stage.hooks.length).toBeGreaterThan(0);
      for (const hook of stage.hooks) {
        for (const cameraY of [0, 120, 180, 360]) {
          expect(cableReachesHook(hookCable(hook.x, hook.y, cameraY), hook.y)).toBe(true);
        }
      }
    }
  });

  it("places landscape face buttons in a spaced bottom-right cluster", () => {
    for (const [width, height] of [[915, 412], [844, 390], [932, 430]] as const) {
      const layout = viewLayout(width, height);
      const placed = placeTouchControls(DEFAULT_CONTROLS, layout);
      const byId = Object.fromEntries(placed.map((control) => [control.id, control]));
      expect(byId.fire.size).toBeGreaterThan(byId.jump.size);
      expect(byId.grapple.size).toBeGreaterThan(byId.crouch.size);
      expect(byId.jump.size).toBeGreaterThanOrEqual(64);
      expect(byId.crouch.size).toBeGreaterThanOrEqual(62);
      expect(byId.stick.x).toBeLessThan(width * 0.28);
      expect(byId.stick.y).toBeGreaterThan(height * 0.62);
      expect(byId.fire.x).toBeGreaterThan(width * 0.62);
      expect(byId.grapple.x).toBeGreaterThan(byId.crouch.x + 40);
      expect(byId.jump.y).toBeLessThan(byId.fire.y - 40);
      expect(byId.fire.y).toBeGreaterThan(byId.grapple.y);
      expect(Math.abs(byId.crouch.y - byId.grapple.y)).toBeLessThan(2);
      const hudBottom = layout.game.y + layout.game.h * (54 / 720);
      expect(byId.pause.y - byId.pause.size / 2).toBeGreaterThanOrEqual(hudBottom - 0.5);
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i];
          const b = placed[j];
          const gap = Math.hypot(a.x - b.x, a.y - b.y) - (a.size + b.size) / 2;
          expect(gap).toBeGreaterThanOrEqual(8);
        }
      }
    }
  });

  it("keeps a saved custom touch layout and restores the new defaults on reset", () => {
    const layout = viewLayout(844, 390);
    const custom = {
      ...DEFAULT_CONTROLS,
      touch: {
        ...DEFAULT_CONTROLS.touch,
        positions: {
          ...DEFAULT_CONTROLS.touch.positions,
          fire: { x: 0.55, y: 0.7 },
        },
      },
    };
    const placed = placeTouchControls(custom, layout);
    const fire = placed.find((control) => control.id === "fire")!;
    expect(fire.x).toBeGreaterThan(844 * 0.5);
    expect(fire.x).toBeLessThan(844 * 0.62);
    const reset = placeTouchControls(DEFAULT_CONTROLS, layout);
    const resetFire = reset.find((control) => control.id === "fire")!;
    expect(resetFire.x).toBeGreaterThan(844 * 0.7);
  });

  it("keeps landscape Controls panel clear of the side touch buttons", () => {
    const cases = [
      viewLayout(915, 412),
      viewLayout(844, 390),
      viewLayout(932, 430),
      viewLayout(844, 390, { top: 0, right: 47, bottom: 21, left: 47 }),
    ];
    for (const layout of cases) {
      const panel = controlsPanelRect(layout);
      for (const leftHanded of [false, true]) {
        for (const size of [1, 1.4]) {
          const placed = placeTouchControls({
            ...DEFAULT_CONTROLS,
            touch: { ...DEFAULT_CONTROLS.touch, leftHanded, size },
          }, layout);
          for (const control of placed) {
            expect(rectsOverlap(controlBox(control), panel)).toBe(false);
          }
        }
      }
    }
  });

  it("keeps landscape menu buttons large and separated", () => {
    const groups = [
      TITLE_LANDSCAPE.map((button) => button.rect),
      pauseButtons(true).map((button) => button.rect),
      [stageSelectBackRect(true), stageSelectResetRect(true), ...[0, 1, 2, 3, 4].map((index) => stageCardRectFor(index, true))],
      [AUDIO_SOUND_LANDSCAPE, AUDIO_BACK_LANDSCAPE],
      [VICTORY_SELECT_LANDSCAPE, VICTORY_TITLE_LANDSCAPE],
      [SHOP_CONTINUE_LANDSCAPE],
    ];
    for (const group of groups) {
      for (const rect of group) {
        expect(rect.h).toBeGreaterThanOrEqual(64);
        expect(rect.y + rect.h).toBeLessThanOrEqual(720);
      }
      for (let i = 0; i < group.length; i++) {
        for (let j = i + 1; j < group.length; j++) {
          expect(hitRect(group[i].x + 2, group[i].y + 2, group[j])).toBe(false);
          const a = group[i];
          const b = group[j];
          const separated = a.x + a.w + 8 <= b.x || b.x + b.w + 8 <= a.x || a.y + a.h + 8 <= b.y || b.y + b.h + 8 <= a.y;
          expect(separated).toBe(true);
        }
      }
    }
    expect(stageSelectBackHit(460, 539, true)).toBe(true);
    expect(stageSelectBackHit(460, 539, false)).toBe(false);
  });
});
