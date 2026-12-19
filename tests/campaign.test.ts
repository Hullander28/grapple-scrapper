import { describe, expect, it } from "vitest";
import { crouchShotHitsBarrel, standingShotHitsBarrel } from "../src/game/barrels";
import { bumpCombo, comboMultiplier, comboReward, createCombo, tickCombo } from "../src/game/combo";
import { hurtbox } from "../src/game/crouch";
import { endlessWaveSpawns, isMiniBossWave } from "../src/game/endless";
import { flameJet, flameReady, slagPulse } from "../src/game/flame";
import { ENDLESS_ARENA, STAGES } from "../src/game/levels";
import { musicStep, stageTheme } from "../src/game/music";
import { overlaps } from "../src/game/physics";
import { rankStage } from "../src/game/ranks";
import {
  canSelectStage,
  defaultSave,
  loadSave,
  markStageBeaten,
  recordEndless,
  recordStageRank,
  writeSave,
} from "../src/game/save";
import { leaveAudioAction, shouldResumeAudio } from "../src/game/audioGate";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

describe("stage 4 foundry", () => {
  it("unlocks the molten foundry after stage 3 and includes flame mechs plus the furnace boss", () => {
    const stage = STAGES[3];
    expect(stage.name).toBe("MOLTEN FOUNDRY");
    expect(stage.foundry).toBe(true);
    expect(stage.boss).toBe(true);
    expect(stage.enemies.some((enemy) => enemy.kind === "flame")).toBe(true);
    expect(stage.caches.length).toBeGreaterThanOrEqual(2);
    expect(stage.hazards.some((hazard) => hazard.kind === "slag")).toBe(true);
    const save = defaultSave();
    markStageBeaten(save, 3);
    expect(canSelectStage(save, 4)).toBe(true);
    expect(flameReady(120, 0)).toBe(true);
    const jet = flameJet({ x: 100, y: 522, w: 86, h: 98, facing: 1 }, false);
    expect(jet.w).toBeGreaterThan(100);
    expect(overlaps(hurtbox(200, 620, false), jet)).toBe(true);
    expect(overlaps(hurtbox(200, 620, true), jet)).toBe(false);
    expect(slagPulse(0.2, 1).warn || slagPulse(0.2, 1).hot || slagPulse(1.4, 1).hot).toBe(true);
  });
});

describe("music and volume", () => {
  it("persists music and sfx volumes and keeps the hide-stop guarantee", () => {
    const storage = memoryStorage();
    const save = defaultSave();
    save.musicVolume = 0.4;
    save.sfxVolume = 0.7;
    writeSave(save, storage);
    const loaded = loadSave(storage);
    expect(loaded.musicVolume).toBeCloseTo(0.4);
    expect(loaded.sfxVolume).toBeCloseTo(0.7);
    expect(stageTheme(1, false, false)).toBe("stage1");
    expect(stageTheme(3, false, false)).toBe("stage3");
    expect(stageTheme(4, false, false)).toBe("stage4");
    expect(stageTheme(4, true, false)).toBe("boss");
    expect(stageTheme(0, false, true)).toBe("endless");
    expect(musicStep("shop", 0).lead).toBeGreaterThan(0);
    expect(shouldResumeAudio({ hidden: true, muted: false, held: false, closed: false })).toBe(false);
    expect(leaveAudioAction("hidden")).toBe("suspend");
    expect(leaveAudioAction("pagehide")).toBe("close");
  });
});

describe("combo ranks and caches", () => {
  it("builds a combo multiplier and awards stage ranks from secrets and combo", () => {
    let combo = createCombo();
    combo = bumpCombo(combo);
    combo = bumpCombo(combo);
    combo = bumpCombo(combo);
    expect(comboMultiplier(combo.count)).toBe(3);
    expect(comboReward(2, combo.count)).toBe(6);
    expect(tickCombo(combo, 3).count).toBe(0);
    expect(rankStage({ time: 60, secrets: 3, secretTotal: 3, maxCombo: 5, damageTaken: 0, score: 90 })).toBe("S");
    expect(rankStage({ time: 180, secrets: 0, secretTotal: 3, maxCombo: 1, damageTaken: 6, score: 12 })).toBe("C");
    const save = defaultSave();
    recordStageRank(save, 1, "A");
    recordStageRank(save, 1, "B");
    expect(save.stageRanks["1"]).toBe("A");
    expect(STAGES.every((stage) => stage.caches.length >= 2)).toBe(true);
  });
});

describe("endless mode", () => {
  it("escalates waves and persists endless bests", () => {
    expect(ENDLESS_ARENA.hooks.length).toBeGreaterThan(2);
    expect(endlessWaveSpawns(1).length).toBeGreaterThan(1);
    expect(endlessWaveSpawns(1).every((spawn) => spawn.kind !== "hover" || spawn.y < 500)).toBe(true);
    expect(isMiniBossWave(5)).toBe(true);
    expect(endlessWaveSpawns(5).some((spawn) => spawn.kind === "furnace")).toBe(true);
    const storage = memoryStorage();
    const save = defaultSave();
    recordEndless(save, 7, 120);
    writeSave(save, storage);
    const loaded = loadSave(storage);
    expect(loaded.endlessBestWave).toBe(7);
    expect(loaded.endlessBestScore).toBe(120);
  });
});

describe("barrel standing shots", () => {
  it("lets both standing and crouching shots detonate a barrel", () => {
    expect(standingShotHitsBarrel(620, 900, 860, 1)).toBe(true);
    expect(crouchShotHitsBarrel(620, 900, 860, 1)).toBe(true);
  });
});
