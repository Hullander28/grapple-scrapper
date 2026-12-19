import { JUMP_SPEED } from "./jump";

export const RUN_SPEED = 280;
export const GRAVITY = 2100;
export const STAGE1_GAP_X = 520;
export const STAGE1_EXTRA_HEALTH = 2;

export interface StageTune {
  enemySpeed: number;
  shotSpeed: number;
  cooldown: number;
  telegraph: number;
  bossHp: number;
  hazardPulse: number;
}

const TUNES: Record<number, StageTune> = {
  1: { enemySpeed: 0.7, shotSpeed: 0.62, cooldown: 1.7, telegraph: 0.55, bossHp: 0, hazardPulse: 0.72 },
  2: { enemySpeed: 0.84, shotSpeed: 0.8, cooldown: 1.32, telegraph: 0.28, bossHp: 0, hazardPulse: 0.86 },
  3: { enemySpeed: 0.96, shotSpeed: 0.94, cooldown: 1.08, telegraph: 0.12, bossHp: 26, hazardPulse: 1 },
  4: { enemySpeed: 1.06, shotSpeed: 1.06, cooldown: 0.94, telegraph: 0, bossHp: 34, hazardPulse: 1.08 },
  5: { enemySpeed: 1.14, shotSpeed: 1.16, cooldown: 0.84, telegraph: 0, bossHp: 42, hazardPulse: 1.16 },
};

export function stageTune(stageId: number): StageTune {
  if (stageId === 0) return TUNES[2];
  return TUNES[stageId] ?? TUNES[3];
}

export function runningJumpDistance(): number {
  const airTime = (2 * JUMP_SPEED) / GRAVITY;
  return RUN_SPEED * airTime;
}

export function stageGapWidth(platforms: { x: number; w: number }[], index: number): number {
  const left = platforms[index];
  const right = platforms[index + 1];
  if (!left || !right) return 0;
  return right.x - (left.x + left.w);
}

export function stageStartHealth(base: number, stageId: number): number {
  return stageId === 1 ? base + STAGE1_EXTRA_HEALTH : base;
}

export function stageEnemySpeed(base: number, stageId: number, hard: boolean, endlessWave = 0): number {
  const tune = stageTune(stageId === 0 ? 2 : stageId);
  const wave = endlessWave > 0 ? Math.min(1.18, 0.78 + endlessWave * 0.06) : 1;
  const hardScale = hard ? (stageId === 1 ? 1.12 : 1.35) : 1;
  return base * tune.enemySpeed * wave * hardScale;
}

export function stageShotSpeed(base: number, stageId: number, hard: boolean): number {
  const tune = stageTune(stageId === 0 ? 2 : stageId);
  const hardScale = hard ? (stageId === 1 ? 1.1 : 1.35) : 1;
  return base * tune.shotSpeed * hardScale;
}

export function stageCooldown(base: number, stageId: number, hard: boolean, bossRush = false): number {
  const tune = stageTune(stageId === 0 ? 2 : stageId);
  const rush = bossRush ? 1.18 : 1;
  const hardScale = hard ? (stageId === 1 ? 0.9 : 0.72) : 1;
  return base * tune.cooldown * rush * hardScale;
}

export function stageTelegraph(stageId: number): number {
  return stageTune(stageId).telegraph;
}

export function stageBossHp(stageId: number, fallback: number): number {
  const hp = stageTune(stageId).bossHp;
  return hp > 0 ? hp : fallback;
}

export function fallRecoveryPoint(
  lastSafe: { x: number; y: number },
  checkpoint: { x: number; y: number },
  checkpointActive: boolean,
): { x: number; y: number } {
  if (checkpointActive && checkpoint.x >= lastSafe.x - 40) return { ...checkpoint };
  return { ...lastSafe };
}

export function grappleTip(touchUi: boolean): string {
  return touchUi ? "TAP GRAPPLE AND HOLD TO SWING ACROSS" : "HOLD GRAPPLE AND JUMP TO SWING ACROSS";
}

export function stageHitDamage(stageId: number): number {
  return stagePlateAbsorb(stageId) ? 1 : 1;
}

export function stagePlateAbsorb(stageId: number): boolean {
  return stageId === 1;
}

export function stageInvuln(stageId: number): number {
  return stageId === 1 ? 1.45 : 1.1;
}

export function hazardPulse(stageId: number): number {
  return stageTune(stageId === 0 ? 2 : stageId).hazardPulse;
}
