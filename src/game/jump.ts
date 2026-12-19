export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER = 0.13;
export const JUMP_SPEED = 760;
export const JUMP_CUT = 300;

export interface JumpMemory {
  coyote: number;
  buffer: number;
}

export function createJumpMemory(): JumpMemory {
  return { coyote: 0, buffer: 0 };
}

export function tickJumpMemory(
  memory: JumpMemory,
  onGround: boolean,
  jumpPressed: boolean,
  dt: number,
): JumpMemory {
  return {
    coyote: onGround ? COYOTE_TIME : Math.max(0, memory.coyote - dt),
    buffer: jumpPressed ? JUMP_BUFFER : Math.max(0, memory.buffer - dt),
  };
}

export function canConsumeJump(memory: JumpMemory, latched: boolean): boolean {
  return !latched && memory.coyote > 0 && memory.buffer > 0;
}

export function consumeJump(): JumpMemory {
  return { coyote: 0, buffer: 0 };
}

export function cutJump(vy: number, jumpHeld: boolean): number {
  if (!jumpHeld && vy < -JUMP_CUT) return -JUMP_CUT;
  return vy;
}
