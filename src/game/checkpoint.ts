export interface CheckpointMark {
  x: number;
  y: number;
}

export function halfwayCheckpoint(stageWidth: number, checkpoints: CheckpointMark[]): CheckpointMark | null {
  if (!checkpoints.length) return null;
  const mid = stageWidth / 2;
  return checkpoints.reduce((best, cp) => (Math.abs(cp.x - mid) < Math.abs(best.x - mid) ? cp : best));
}

export function checkpointReached(playerX: number, feet: number, cp: CheckpointMark): boolean {
  return Math.abs(playerX - cp.x) < 46 && Math.abs(feet - cp.y) < 84;
}

export function respawnAtCheckpoint(
  cp: CheckpointMark,
  playerH: number,
  maxHp: number,
): { x: number; y: number; hp: number; invuln: number } {
  return {
    x: cp.x,
    y: cp.y - playerH,
    hp: maxHp,
    invuln: 1.4,
  };
}
