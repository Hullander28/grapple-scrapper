import { describe, expect, it } from "vitest";
import {
  canConsumeJump,
  consumeJump,
  createJumpMemory,
  cutJump,
  JUMP_BUFFER,
  JUMP_SPEED,
  tickJumpMemory,
} from "../src/game/jump";

describe("jump feel", () => {
  it("allows a jump while standing on the ground", () => {
    let memory = createJumpMemory();
    memory = tickJumpMemory(memory, true, true, 1 / 60);
    expect(canConsumeJump(memory, false)).toBe(true);
    expect(JUMP_SPEED).toBeGreaterThan(600);
  });

  it("keeps a short coyote window after leaving a ledge", () => {
    let memory = tickJumpMemory(createJumpMemory(), true, false, 1 / 60);
    memory = tickJumpMemory(memory, false, true, 0.05);
    expect(canConsumeJump(memory, false)).toBe(true);
  });

  it("expires coyote time after the grace window", () => {
    let memory = tickJumpMemory(createJumpMemory(), true, false, 1 / 60);
    memory = tickJumpMemory(memory, false, false, 0.2);
    memory = tickJumpMemory(memory, false, true, 1 / 60);
    expect(canConsumeJump(memory, false)).toBe(false);
  });

  it("buffers a jump pressed just before landing", () => {
    let memory = tickJumpMemory(createJumpMemory(), false, true, 1 / 60);
    memory = tickJumpMemory(memory, false, false, JUMP_BUFFER * 0.5);
    memory = tickJumpMemory(memory, true, false, 1 / 60);
    expect(canConsumeJump(memory, false)).toBe(true);
  });

  it("does not jump while the magnet arm is latched", () => {
    const memory = tickJumpMemory(createJumpMemory(), true, true, 1 / 60);
    expect(canConsumeJump(memory, true)).toBe(false);
  });

  it("clears coyote and buffer after the jump is consumed", () => {
    const memory = consumeJump();
    expect(canConsumeJump(memory, false)).toBe(false);
  });

  it("cuts jump height when the button is released early", () => {
    expect(cutJump(-760, false)).toBe(-300);
    expect(cutJump(-760, true)).toBe(-760);
  });
});
