import { describe, expect, it } from "vitest";
import { canStand, CROUCH_H, hurtbox, shotHits, STAND_H, standingShotY } from "../src/game/crouch";

describe("crouch ducking", () => {
  const feet = 620;
  const shot = { x: 120, y: standingShotY(feet), w: 10, h: 10 };

  it("lets a standing-height shot hit the upright hero", () => {
    expect(shotHits(hurtbox(100, feet, false), shot)).toBe(true);
  });

  it("lets that same mid-height shot pass over a crouch", () => {
    const crouch = hurtbox(100, feet, true);
    expect(crouch.h).toBe(CROUCH_H);
    expect(crouch.y).toBeGreaterThan(hurtbox(100, feet, false).y);
    expect(shotHits(crouch, shot)).toBe(false);
    expect(shot.y + shot.h).toBeLessThanOrEqual(crouch.y);
  });

  it("keeps the crouched hurtbox planted on the same feet", () => {
    const crouch = hurtbox(80, feet, true);
    expect(crouch.y + crouch.h).toBe(feet);
    expect(STAND_H).toBeGreaterThan(CROUCH_H);
  });

  it("refuses to stand when a ceiling blocks the upright hurtbox", () => {
    expect(canStand(100, feet, [{ x: 90, y: feet - 70, w: 80, h: 16 }])).toBe(false);
    expect(canStand(100, feet, [])).toBe(true);
  });
});
