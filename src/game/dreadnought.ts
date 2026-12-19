export const DREADNOUGHT_HP = 42;
export const DREADNOUGHT_SLAM_RANGE = 240;

export function dreadnoughtPhase(hp: number, maxHp: number): number {
  return hp <= maxHp * 0.5 ? 2 : 1;
}

export function dreadnoughtFireCooldown(phase: number, hard = false): number {
  const base = phase >= 2 ? 0.78 : 1.25;
  return hard ? base * 0.78 : base;
}

export function dreadnoughtSlamCooldown(phase: number, hard = false): number {
  const base = phase >= 2 ? 1.9 : 2.7;
  return hard ? base * 0.82 : base;
}

export function dreadnoughtSlamHits(playerX: number, bossX: number, onGround: boolean, phase: number): boolean {
  if (!onGround) return false;
  const range = phase >= 2 ? DREADNOUGHT_SLAM_RANGE + 40 : DREADNOUGHT_SLAM_RANGE;
  return Math.abs(playerX - bossX) < range;
}

export function turbinePulse(time: number, seed: number): { hot: boolean; warn: boolean } {
  const wave = (Math.sin(time * 2.1 + seed) + 1) * 0.5;
  return { hot: wave > 0.64, warn: wave > 0.4 && wave <= 0.64 };
}

export function laserPulse(time: number, seed: number): { hot: boolean; warn: boolean } {
  const wave = (Math.sin(time * 1.55 + seed) + 1) * 0.5;
  return { hot: wave > 0.7, warn: wave > 0.42 && wave <= 0.7 };
}
