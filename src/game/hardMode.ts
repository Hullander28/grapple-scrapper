export function hardSpeed(base: number, hard: boolean): number {
  return hard ? base * 1.35 : base;
}

export function hardCooldown(base: number, hard: boolean): number {
  return hard ? base * 0.72 : base;
}

export function scrapMultiplier(hard: boolean): number {
  return hard ? 2 : 1;
}

export function hardGoldEarned(hardBeaten: number[], stageId: number): boolean {
  return hardBeaten.includes(stageId);
}
