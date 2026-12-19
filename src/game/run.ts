export const RUN_FRAME_COUNT = 6;
export const RUN_STRIDE = 26;
export const RUN_SPEED_THRESHOLD = 28;

export type HeroPose = "idle" | "run" | "fire" | "crouch" | "crouchFire" | "air";

export function isRunMoving(onGround: boolean, crouching: boolean, grappling: boolean, vx: number): boolean {
  return onGround && !crouching && !grappling && Math.abs(vx) >= RUN_SPEED_THRESHOLD;
}

export function advanceRunDistance(distance: number, vx: number, dt: number, moving: boolean): number {
  if (!moving) return 0;
  return distance + Math.abs(vx) * dt;
}

export function runFrameIndex(distance: number, frameCount = RUN_FRAME_COUNT, stride = RUN_STRIDE): number {
  if (frameCount <= 0) return 0;
  if (distance <= 0) return 0;
  return Math.floor(distance / stride) % frameCount;
}

export function runCadence(speed: number, stride = RUN_STRIDE): number {
  return Math.abs(speed) / stride;
}

export function selectHeroPose(state: {
  onGround: boolean;
  crouching: boolean;
  grappling: boolean;
  vx: number;
  firing: boolean;
}): HeroPose {
  if (state.grappling || !state.onGround) return "air";
  if (state.crouching) return state.firing ? "crouchFire" : "crouch";
  if (isRunMoving(state.onGround, state.crouching, state.grappling, state.vx)) return "run";
  if (state.firing) return "fire";
  return "idle";
}

export function isPlantFrame(frame: number): boolean {
  return frame === 0 || frame === 2 || frame === 3 || frame === 5;
}
