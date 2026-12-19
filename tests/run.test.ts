import { describe, expect, it } from "vitest";
import {
  advanceRunDistance,
  isPlantFrame,
  runCadence,
  runFrameIndex,
  selectHeroPose,
} from "../src/game/run";

describe("run animation", () => {
  it("advances through distinct frames as the hero travels", () => {
    let distance = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 30; i++) {
      distance = advanceRunDistance(distance, 260, 1 / 60, true);
      seen.add(runFrameIndex(distance));
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
    expect([...seen].every((frame) => frame >= 0 && frame < 6)).toBe(true);
  });

  it("cycles faster when horizontal speed is higher", () => {
    const slow = runCadence(80);
    const fast = runCadence(260);
    expect(fast).toBeGreaterThan(slow);
    const slowFrames = runFrameIndex(advanceRunDistance(0, 80, 0.4, true));
    const fastDistance = advanceRunDistance(0, 260, 0.4, true);
    expect(fastDistance).toBeGreaterThan(advanceRunDistance(0, 80, 0.4, true));
    expect(runFrameIndex(fastDistance)).not.toBe(slowFrames);
  });

  it("resets to the first frame when the hero stops", () => {
    const moving = advanceRunDistance(40, 200, 0.2, true);
    expect(runFrameIndex(moving)).toBeGreaterThan(0);
    expect(advanceRunDistance(moving, 0, 0.2, false)).toBe(0);
    expect(runFrameIndex(0)).toBe(0);
  });

  it("keeps the run pose while firing and leaves run for idle, crouch, and air", () => {
    expect(selectHeroPose({ onGround: true, crouching: false, grappling: false, vx: 180, firing: true })).toBe("run");
    expect(selectHeroPose({ onGround: true, crouching: false, grappling: false, vx: 180, firing: false })).toBe("run");
    expect(selectHeroPose({ onGround: true, crouching: false, grappling: false, vx: 0, firing: false })).toBe("idle");
    expect(selectHeroPose({ onGround: true, crouching: false, grappling: false, vx: 0, firing: true })).toBe("fire");
    expect(selectHeroPose({ onGround: true, crouching: true, grappling: false, vx: 120, firing: false })).toBe("crouch");
    expect(selectHeroPose({ onGround: false, crouching: false, grappling: false, vx: 180, firing: false })).toBe("air");
    expect(selectHeroPose({ onGround: true, crouching: false, grappling: true, vx: 40, firing: false })).toBe("air");
  });

  it("marks planted stride frames for footstep dust", () => {
    expect(isPlantFrame(0)).toBe(true);
    expect(isPlantFrame(1)).toBe(false);
    expect(isPlantFrame(3)).toBe(true);
  });
});
