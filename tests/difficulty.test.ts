import { describe, expect, it } from "vitest";
import { audioContextUsable, leaveAudioAction } from "../src/game/audioGate";
import {
  fallRecoveryPoint,
  grappleTip,
  hazardPulse,
  runningJumpDistance,
  stageBossHp,
  stageCooldown,
  stageEnemySpeed,
  stageGapWidth,
  stageInvuln,
  stagePlateAbsorb,
  stageShotSpeed,
  stageStartHealth,
  stageTelegraph,
  stageTune,
} from "../src/game/difficulty";
import { endlessWaveSpawns } from "../src/game/endless";
import { hardCooldown, hardSpeed } from "../src/game/hardMode";
import { portraitShopCanvasCards } from "../src/game/layout";
import { STAGES } from "../src/game/levels";
import { hintHasKeyboardKeys } from "../src/game/menus";

describe("campaign difficulty curve", () => {
  it("ramps enemy count, speed, shots, hazards, and boss toughness stage by stage", () => {
    const counts = STAGES.map((stage) => stage.enemies.length);
    expect(counts).toEqual([4, 6, 7, 8, 9]);
    for (let id = 1; id < 5; id++) {
      expect(stageTune(id + 1).enemySpeed).toBeGreaterThan(stageTune(id).enemySpeed);
      expect(stageTune(id + 1).shotSpeed).toBeGreaterThan(stageTune(id).shotSpeed);
      expect(stageTune(id + 1).cooldown).toBeLessThan(stageTune(id).cooldown);
      expect(stageTune(id + 1).hazardPulse).toBeGreaterThan(stageTune(id).hazardPulse);
      expect(stageTune(id + 1).enemySpeed - stageTune(id).enemySpeed).toBeLessThan(0.2);
      expect(stageTune(id).shotSpeed - stageTune(id + 1).shotSpeed).toBeLessThan(0);
    }
    expect(stageBossHp(3, 28)).toBe(26);
    expect(stageBossHp(4, 34)).toBe(34);
    expect(stageBossHp(5, 42)).toBe(42);
    expect(stageBossHp(4, 34)).toBeGreaterThan(stageBossHp(3, 28));
    expect(stageBossHp(5, 42)).toBeGreaterThan(stageBossHp(4, 34));
    expect(STAGES[1].hazards.length).toBeGreaterThan(STAGES[0].hazards.length);
    expect(STAGES[2].hazards.length).toBeGreaterThan(STAGES[1].hazards.length);
  });

  it("keeps Stage 1 forgiving for a new player", () => {
    const stage = STAGES[0];
    expect(stage.enemies.length).toBeLessThan(STAGES[1].enemies.length);
    expect(stage.checkpoints.length).toBeGreaterThanOrEqual(1);
    expect(stage.pickups.filter((item) => item.repair).length).toBeGreaterThanOrEqual(3);
    expect(stageStartHealth(4, 1)).toBe(6);
    expect(stageStartHealth(4, 2)).toBe(4);
    expect(stageTelegraph(1)).toBeGreaterThan(stageTelegraph(2));
    expect(stageCooldown(1.35, 1, false)).toBeGreaterThan(stageCooldown(1.35, 2, false));
    expect(stageShotSpeed(240, 1, false)).toBeLessThan(stageShotSpeed(240, 2, false));
    expect(stageEnemySpeed(46, 1, false)).toBeLessThan(stageEnemySpeed(46, 2, false));
    expect(stageInvuln(1)).toBeGreaterThan(stageInvuln(2));
    expect(stagePlateAbsorb(1)).toBe(true);
    expect(stagePlateAbsorb(2)).toBe(false);
    const gap = stageGapWidth(stage.platforms, 0);
    expect(gap).toBeLessThan(runningJumpDistance());
    expect(gap).toBeLessThan(200);
    expect(stage.hooks[0].x).toBeGreaterThan(560);
    expect(stage.hooks[0].x).toBeLessThan(700);
  });

  it("keeps Hard Mode harder than Normal at every stage, with a reasonable Stage 1", () => {
    for (const id of [1, 2, 3, 4, 5]) {
      expect(stageEnemySpeed(46, id, true)).toBeGreaterThan(stageEnemySpeed(46, id, false));
      expect(stageShotSpeed(240, id, true)).toBeGreaterThan(stageShotSpeed(240, id, false));
      expect(stageCooldown(1.35, id, true)).toBeLessThan(stageCooldown(1.35, id, false));
    }
    expect(stageEnemySpeed(46, 1, true)).toBeLessThan(stageEnemySpeed(46, 2, false));
    expect(stageCooldown(1.35, 1, true)).toBeGreaterThan(stageCooldown(1.35, 2, false));
    expect(hardSpeed(40, true)).toBeCloseTo(54);
    expect(hardCooldown(1, true)).toBeCloseTo(0.72);
    expect(hardSpeed(40, true, 1)).toBeCloseTo(44.8);
    expect(hardCooldown(1, true, 1)).toBeCloseTo(0.9);
  });

  it("ramps Endless and Boss Rush gently, then stays challenging", () => {
    expect(endlessWaveSpawns(1).length).toBe(2);
    expect(endlessWaveSpawns(4).length).toBeGreaterThan(endlessWaveSpawns(1).length);
    expect(endlessWaveSpawns(8).length).toBeGreaterThanOrEqual(6);
    expect(stageEnemySpeed(46, 0, false, 1)).toBeLessThan(stageEnemySpeed(46, 0, false, 4));
    expect(stageCooldown(1.5, 3, false, true)).toBeGreaterThan(stageCooldown(1.5, 3, false, false));
    expect(stageTune(0).enemySpeed).toBe(stageTune(2).enemySpeed);
  });

  it("recovers Stage 1 falls to the last safe platform or checkpoint", () => {
    expect(fallRecoveryPoint({ x: 500, y: 546 }, { x: 90, y: 560 }, false)).toEqual({ x: 500, y: 546 });
    expect(fallRecoveryPoint({ x: 1400, y: 486 }, { x: 1500, y: 560 }, true)).toEqual({ x: 1500, y: 560 });
    expect(fallRecoveryPoint({ x: 2000, y: 546 }, { x: 1500, y: 560 }, true)).toEqual({ x: 2000, y: 546 });
  });

  it("shows a touch grapple tip without keyboard keys, and draws the portrait shop once", () => {
    expect(hintHasKeyboardKeys(grappleTip(true))).toBe(false);
    expect(grappleTip(true)).toContain("GRAPPLE");
    expect(grappleTip(false)).toContain("GRAPPLE");
    expect(portraitShopCanvasCards("portrait")).toBe(false);
    expect(portraitShopCanvasCards("landscape")).toBe(true);
    expect(portraitShopCanvasCards("desktop")).toBe(true);
  });

  it("guards audio shutdown when the context never started or is already closed", () => {
    expect(audioContextUsable(null, false)).toBe(false);
    expect(audioContextUsable("none", false)).toBe(false);
    expect(audioContextUsable("closed", false)).toBe(false);
    expect(audioContextUsable("running", true)).toBe(false);
    expect(audioContextUsable("running", false)).toBe(true);
    expect(audioContextUsable("suspended", false)).toBe(true);
    expect(leaveAudioAction("pagehide")).toBe("close");
    expect(leaveAudioAction("hidden")).toBe("suspend");
    expect(hazardPulse(1)).toBeLessThan(hazardPulse(5));
  });
});
