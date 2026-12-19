export const BOSS_RUSH_STAGES = [3, 4, 5] as const;

export function bossRushStage(index: number): number {
  return BOSS_RUSH_STAGES[Math.max(0, Math.min(BOSS_RUSH_STAGES.length - 1, index))];
}

export function nextBossRushIndex(index: number): number | null {
  const next = index + 1;
  return next < BOSS_RUSH_STAGES.length ? next : null;
}

export function restoreBossRushHealth(hp: number, maxHp: number): number {
  return Math.min(maxHp, hp + 2);
}

export function betterBossRushTime(best: number, time: number): number {
  if (time <= 0) return best;
  if (best <= 0) return time;
  return Math.min(best, time);
}

export function formatRushTime(time: number): string {
  const clamped = Math.max(0, time);
  const minutes = Math.floor(clamped / 60);
  const seconds = clamped - minutes * 60;
  return `${minutes}:${seconds.toFixed(2).padStart(5, "0")}`;
}
