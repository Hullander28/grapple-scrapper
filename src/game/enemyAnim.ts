export type MechKind = "scout" | "riot" | "hover" | "flame" | "furnace" | "sniper";

export interface MechAnim {
  walk: number;
  bob: number;
  stride: number;
  recoil: number;
  flash: number;
  tilt: number;
  thrust: number;
  telegraph: number;
}

export function stepWalk(phase: number, speed: number, dt: number): number {
  return phase + Math.abs(speed) * dt * 0.085;
}

export function walkPose(phase: number, moving: boolean): { bob: number; stride: number; leftLift: number; rightLift: number } {
  if (!moving) return { bob: 0, stride: 0, leftLift: 0, rightLift: 0 };
  const swing = Math.sin(phase);
  return {
    bob: Math.abs(Math.sin(phase * 2)) * 3.2,
    stride: swing * 5,
    leftLift: Math.max(0, swing) * 6,
    rightLift: Math.max(0, -swing) * 6,
  };
}

export function hoverPose(phase: number, vx: number): { bob: number; tilt: number; thrust: number } {
  return {
    bob: Math.sin(phase * 2.4) * 7,
    tilt: Math.max(-0.28, Math.min(0.28, vx * 0.004)),
    thrust: 0.65 + (Math.sin(phase * 9) * 0.5 + 0.5) * 0.35,
  };
}

export function fireRecoil(recoil: number, dt: number): number {
  return Math.max(0, recoil - dt);
}

export function bossPulse(time: number, phase: number): number {
  const rate = phase >= 2 ? 7.5 : 4.2;
  return 0.55 + (Math.sin(time * rate) * 0.5 + 0.5) * 0.45;
}

export function bossTelegraph(cooldown: number, window = 0.42): number {
  if (cooldown > window || cooldown < 0) return 0;
  return 1 - cooldown / window;
}

export function shouldPlantDust(prevPhase: number, phase: number): boolean {
  const prev = Math.floor(prevPhase / Math.PI);
  const next = Math.floor(phase / Math.PI);
  return next !== prev;
}
