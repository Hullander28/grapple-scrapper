import type { Rect } from "./physics";

export const SHIELD_RECHARGE = 10;
export const EMP_RADIUS = 170;
export const EMP_STUN = 1.5;
export const EMP_DAMAGE = 2;
export const HIGH_JUMP_TIME = 0.16;
export const DOUBLE_JUMP_SPEED = 700;

export interface ShieldState {
  ready: boolean;
  recharge: number;
}

export function createShield(owned: boolean): ShieldState {
  return { ready: owned, recharge: 0 };
}

export function tickShield(state: ShieldState, owned: boolean, dt: number): ShieldState {
  if (!owned) return { ready: false, recharge: 0 };
  if (state.ready) return state;
  const recharge = Math.max(0, state.recharge - dt);
  return { ready: recharge <= 0, recharge };
}

export function absorbShieldHit(state: ShieldState): { absorbed: boolean; next: ShieldState } {
  if (!state.ready) return { absorbed: false, next: state };
  return { absorbed: true, next: { ready: false, recharge: SHIELD_RECHARGE } };
}

export function canDoubleJump(owned: boolean, onGround: boolean, airJumps: number, latched: boolean): boolean {
  return owned && !onGround && !latched && airJumps > 0;
}

export function slamReady(owned: boolean, onGround: boolean, airTime: number, fromSwing: boolean): boolean {
  return owned && !onGround && (fromSwing || airTime >= HIGH_JUMP_TIME);
}

export function empHits(origin: { x: number; y: number }, target: Rect): boolean {
  const cx = target.x + target.w / 2;
  const cy = target.y + target.h / 2;
  return Math.hypot(cx - origin.x, cy - origin.y) <= EMP_RADIUS;
}
