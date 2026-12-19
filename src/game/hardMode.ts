export function hardSpeed(base: number, hard: boolean, stageId = 3): number {
  if (!hard) return base;
  return base * (stageId === 1 ? 1.12 : 1.35);
}

export function hardCooldown(base: number, hard: boolean, stageId = 3): number {
  if (!hard) return base;
  return base * (stageId === 1 ? 0.9 : 0.72);
}

export function scrapMultiplier(hard: boolean): number {
  return hard ? 2 : 1;
}

export function hardGoldEarned(hardBeaten: number[], stageId: number): boolean {
  return hardBeaten.includes(stageId);
}
