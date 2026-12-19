import { describe, expect, it } from "vitest";
import { checkpointReached, halfwayCheckpoint, respawnAtCheckpoint } from "../src/game/checkpoint";
import {
  addScore,
  canSelectStage,
  defaultSave,
  loadSave,
  markStageBeaten,
  resetProgress,
  writeSave,
} from "../src/game/save";
import {
  barrelBlastHits,
  flingBarrel,
  kickKnockback,
  nearestMagnetBolt,
  pullBolt,
  swingKickReady,
} from "../src/game/tricks";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

describe("saved progress", () => {
  it("persists unlocks, upgrades, scrap, and best score across reload", () => {
    const storage = memoryStorage();
    const save = defaultSave();
    addScore(save, 12);
    save.upgrades.plasma = true;
    markStageBeaten(save, 1);
    writeSave(save, storage);
    const loaded = loadSave(storage);
    expect(loaded.unlockedStage).toBe(2);
    expect(loaded.beatenStages).toEqual([1]);
    expect(loaded.upgrades.plasma).toBe(true);
    expect(loaded.scrap).toBe(12);
    expect(loaded.bestScore).toBe(12);
  });

  it("lets stage select open only unlocked stages and resets progress after confirm data", () => {
    const save = defaultSave();
    expect(canSelectStage(save, 1)).toBe(true);
    expect(canSelectStage(save, 2)).toBe(false);
    markStageBeaten(save, 1);
    expect(canSelectStage(save, 2)).toBe(true);
    expect(canSelectStage(save, 4)).toBe(false);
    markStageBeaten(save, 3);
    expect(canSelectStage(save, 4)).toBe(true);
    const reset = resetProgress({ ...save, muted: true });
    expect(reset.unlockedStage).toBe(1);
    expect(reset.scrap).toBe(0);
    expect(reset.bestScore).toBe(0);
    expect(reset.muted).toBe(true);
  });
});

describe("checkpoints", () => {
  it("activates the halfway beacon and respawns with full health", () => {
    const mid = halfwayCheckpoint(5600, [{ x: 1500, y: 560 }, { x: 2860, y: 620 }, { x: 3460, y: 560 }]);
    expect(mid?.x).toBe(2860);
    expect(checkpointReached(2860, 620, mid!)).toBe(true);
    expect(respawnAtCheckpoint(mid!, 74, 4)).toEqual({ x: 2860, y: 546, hp: 4, invuln: 1.4 });
  });
});

describe("grapple tricks", () => {
  it("magnet-pulls the nearest scrap bolt toward the hero", () => {
    const index = nearestMagnetBolt({ x: 100, y: 100 }, [
      { x: 400, y: 100 },
      { x: 160, y: 110 },
    ]);
    expect(index).toBe(1);
    const pulled = pullBolt({ x: 160, y: 110 }, { x: 100, y: 100 }, 0.1);
    expect(pulled.x).toBeLessThan(160);
    expect(pullBolt({ x: 108, y: 100 }, { x: 100, y: 100 }, 0.1).arrived).toBe(true);
  });

  it("blasts nearby mechs and flings a grabbed barrel forward", () => {
    expect(barrelBlastHits({ x: 200, y: 200 }, { x: 180, y: 160, w: 50, h: 60 })).toBe(true);
    expect(barrelBlastHits({ x: 200, y: 200 }, { x: 500, y: 200, w: 40, h: 40 })).toBe(false);
    expect(flingBarrel(1).vx).toBeGreaterThan(400);
  });

  it("charges a swing kick at high speed and knocks the mech back", () => {
    expect(swingKickReady(460, 0)).toBe(true);
    expect(swingKickReady(120, 0)).toBe(false);
    expect(swingKickReady(120, 0.2)).toBe(true);
    expect(kickKnockback(-1).vx).toBeLessThan(0);
  });
});
