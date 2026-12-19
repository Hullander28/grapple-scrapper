import { describe, expect, it } from "vitest";
import { bossPulse, bossTelegraph, hoverPose, shouldPlantDust, stepWalk, walkPose } from "../src/game/enemyAnim";
import { decayShake, hitFlashStrength, scrapDebris, sparkBurst, stepDebris } from "../src/game/juice";

describe("enemy animation states", () => {
  it("advances a walk cycle and alternates the stride", () => {
    const next = stepWalk(0, 46, 0.2);
    expect(next).toBeGreaterThan(0);
    const pose = walkPose(Math.PI / 2, true);
    expect(pose.leftLift).toBeGreaterThan(pose.rightLift);
    expect(walkPose(0, false).bob).toBe(0);
  });

  it("bobs, tilts, and pulses hover thrust", () => {
    const pose = hoverPose(0.4, 80);
    expect(pose.thrust).toBeGreaterThan(0.6);
    expect(pose.tilt).toBeGreaterThan(0);
    expect(hoverPose(0.4, -80).tilt).toBeLessThan(0);
  });

  it("pulses the boss core and telegraphs before a shot", () => {
    expect(bossPulse(0.2, 2)).toBeGreaterThan(0.5);
    expect(bossTelegraph(0.2)).toBeGreaterThan(0);
    expect(bossTelegraph(1.2)).toBe(0);
  });

  it("emits dust when a stride plants", () => {
    expect(shouldPlantDust(3.0, 3.2)).toBe(true);
    expect(shouldPlantDust(1.0, 1.1)).toBe(false);
  });
});

describe("hit juice", () => {
  it("flashes white while the hit timer is active and decays shake quickly", () => {
    expect(hitFlashStrength(0.12)).toBe(1);
    expect(hitFlashStrength(0)).toBe(0);
    expect(decayShake(10, 0.1)).toBeLessThan(10);
    expect(decayShake(1, 1)).toBe(0);
  });

  it("spawns sparks and scrap debris that expire", () => {
    expect(sparkBurst(10, 10, "#fff", 6)).toHaveLength(6);
    const debris = scrapDebris(4, 8, 5);
    expect(debris).toHaveLength(5);
    expect(stepDebris(debris, 2)).toHaveLength(0);
  });
});
