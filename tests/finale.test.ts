import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BOSS_RUSH_STAGES,
  betterBossRushTime,
  bossRushStage,
  formatRushTime,
  nextBossRushIndex,
  restoreBossRushHealth,
} from "../src/game/bossRush";
import {
  DREADNOUGHT_HP,
  dreadnoughtFireCooldown,
  dreadnoughtPhase,
  dreadnoughtSlamHits,
  laserPulse,
  turbinePulse,
} from "../src/game/dreadnought";
import { hardCooldown, hardGoldEarned, hardSpeed, scrapMultiplier } from "../src/game/hardMode";
import { BOSS_RUSH_ARENAS, STAGES } from "../src/game/levels";
import { shopCardRect, shopItemAt, stageCardRect, stageSelectAt } from "../src/game/menus";
import { stageTheme } from "../src/game/music";
import {
  absorbShieldHit,
  canDoubleJump,
  createShield,
  empHits,
  SHIELD_RECHARGE,
  slamReady,
  tickShield,
} from "../src/game/powers";
import {
  canSelectStage,
  defaultSave,
  loadSave,
  markHardBeaten,
  markStageBeaten,
  recordBossRushTime,
  writeSave,
} from "../src/game/save";
import {
  crouchDodgesSniper,
  jumpClearsSniper,
  SNIPER_TELEGRAPH,
  sniperReady,
  sniperShotRect,
  standHitBySniper,
} from "../src/game/sniper";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

describe("stage 5 sky dreadnought", () => {
  it("unlocks after stage 4 and includes snipers, sky hazards, caches, and the command boss", () => {
    const stage = STAGES[4];
    expect(stage.name).toBe("SKY DREADNOUGHT");
    expect(stage.dreadnought).toBe(true);
    expect(stage.boss).toBe(true);
    expect(stage.enemies.filter((enemy) => enemy.kind === "sniper").length).toBeGreaterThanOrEqual(3);
    expect(stage.hazards.some((hazard) => hazard.kind === "turbine")).toBe(true);
    expect(stage.hazards.some((hazard) => hazard.kind === "laser")).toBe(true);
    const draw = readFileSync(resolve(__dirname, "../src/game/Game.ts"), "utf8");
    const turbineDraw = draw.slice(draw.indexOf("private drawTurbine"), draw.indexOf("private drawLaserHazard"));
    expect(turbineDraw).toContain("quadraticCurveTo");
    expect(turbineDraw).toContain("#ffbf2e");
    expect(turbineDraw).not.toContain("i * (Math.PI / 2)");
    expect(stage.platforms.some((plat) => plat.moveX || plat.moveY)).toBe(true);
    expect(stage.checkpoints.length).toBeGreaterThanOrEqual(2);
    expect(stage.barrels.length).toBeGreaterThanOrEqual(2);
    expect(stage.caches.length).toBeGreaterThanOrEqual(2);
    expect(stageTheme(5, false, false)).toBe("stage5");
    const save = defaultSave();
    markStageBeaten(save, 4);
    expect(canSelectStage(save, 5)).toBe(true);
    markStageBeaten(save, 5);
    expect(save.cleared).toBe(true);
  });

  it("telegraphs a sniper shot that standing heroes take and crouch or jump can dodge", () => {
    expect(SNIPER_TELEGRAPH).toBeCloseTo(0.7);
    expect(sniperReady(200, 0)).toBe(true);
    expect(sniperReady(800, 0)).toBe(false);
    const shot = sniperShotRect(180, 620);
    expect(standHitBySniper(160, 620, shot)).toBe(true);
    expect(crouchDodgesSniper(160, 620, shot)).toBe(true);
    expect(jumpClearsSniper(470, 74, shot)).toBe(true);
  });

  it("runs a two-phase dreadnought boss with slam range and pulsed sky hazards", () => {
    expect(DREADNOUGHT_HP).toBeGreaterThan(34);
    expect(dreadnoughtPhase(42, 42)).toBe(1);
    expect(dreadnoughtPhase(20, 42)).toBe(2);
    expect(dreadnoughtFireCooldown(2)).toBeLessThan(dreadnoughtFireCooldown(1));
    expect(dreadnoughtSlamHits(6100, 6120, true, 1)).toBe(true);
    expect(dreadnoughtSlamHits(6100, 6120, false, 1)).toBe(false);
    expect(turbinePulse(0.2, 1).warn || turbinePulse(0.8, 1).hot || turbinePulse(1.4, 1).hot).toBe(true);
    expect(laserPulse(0.2, 1).warn || laserPulse(1.1, 1).hot || laserPulse(1.8, 1).hot).toBe(true);
  });
});

describe("scrap shop superpowers", () => {
  it("allows one mid-air thruster jump and an EMP slam from a swing or high jump", () => {
    expect(canDoubleJump(true, false, 1, false)).toBe(true);
    expect(canDoubleJump(true, true, 1, false)).toBe(false);
    expect(canDoubleJump(false, false, 1, false)).toBe(false);
    expect(slamReady(true, false, 0.2, false)).toBe(true);
    expect(slamReady(true, false, 0.05, true)).toBe(true);
    expect(slamReady(true, true, 0.4, true)).toBe(false);
    expect(empHits({ x: 100, y: 200 }, { x: 140, y: 180, w: 40, h: 40 })).toBe(true);
    expect(empHits({ x: 100, y: 200 }, { x: 400, y: 180, w: 40, h: 40 })).toBe(false);
  });

  it("absorbs one hit with the energy shield and recharges after about 10 seconds", () => {
    let shield = createShield(true);
    const first = absorbShieldHit(shield);
    expect(first.absorbed).toBe(true);
    shield = first.next;
    expect(shield.ready).toBe(false);
    expect(shield.recharge).toBe(SHIELD_RECHARGE);
    expect(absorbShieldHit(shield).absorbed).toBe(false);
    shield = tickShield(shield, true, 4);
    expect(shield.ready).toBe(false);
    shield = tickShield(shield, true, 6);
    expect(shield.ready).toBe(true);
    expect(SHIELD_RECHARGE).toBe(10);
  });

  it("keeps the ten shop cards tappable in a two-row deck", () => {
    expect(shopItemAt(shopCardRect(0).x + 10, shopCardRect(0).y + 10, 10)).toBe(0);
    expect(shopItemAt(shopCardRect(6).x + 10, shopCardRect(6).y + 10, 10)).toBe(6);
    expect(shopItemAt(shopCardRect(9).x + 10, shopCardRect(9).y + 10, 10)).toBe(9);
    expect(shopCardRect(9).y + shopCardRect(9).h).toBeLessThan(520);
  });
});

describe("boss rush and hard mode", () => {
  it("runs reactor, furnace, then dreadnought with a saved best time", () => {
    expect(BOSS_RUSH_STAGES).toEqual([3, 4, 5]);
    expect(bossRushStage(0)).toBe(3);
    expect(nextBossRushIndex(0)).toBe(1);
    expect(nextBossRushIndex(2)).toBeNull();
    expect(restoreBossRushHealth(2, 4)).toBe(4);
    expect(betterBossRushTime(0, 42.5)).toBe(42.5);
    expect(betterBossRushTime(42.5, 40)).toBe(40);
    expect(formatRushTime(65.2)).toBe("1:05.20");
    expect(BOSS_RUSH_ARENAS).toHaveLength(3);
    expect(BOSS_RUSH_ARENAS[2].dreadnought).toBe(true);
    const storage = memoryStorage();
    const save = defaultSave();
    recordBossRushTime(save, 88.4);
    recordBossRushTime(save, 91);
    writeSave(save, storage);
    expect(loadSave(storage).bossRushBestTime).toBeCloseTo(88.4);
  });

  it("speeds enemies, doubles scrap, and persists gold badges for hard clears", () => {
    expect(hardSpeed(40, true)).toBeCloseTo(54);
    expect(hardCooldown(1, true)).toBeCloseTo(0.72);
    expect(scrapMultiplier(true)).toBe(2);
    expect(scrapMultiplier(false)).toBe(1);
    const storage = memoryStorage();
    const save = defaultSave();
    save.hardMode = true;
    markHardBeaten(save, 1);
    markHardBeaten(save, 5);
    writeSave(save, storage);
    const loaded = loadSave(storage);
    expect(loaded.hardMode).toBe(true);
    expect(loaded.hardBeatenStages).toEqual([1, 5]);
    expect(hardGoldEarned(loaded.hardBeatenStages, 5)).toBe(true);
    expect(stageSelectAt(stageCardRect(4).x + 20, stageCardRect(4).y + 20, 5)).toBe(5);
  });
});
