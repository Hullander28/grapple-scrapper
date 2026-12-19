export const FLAME_RANGE = 280;
export const FLAME_TELEGRAPH = 0.45;
export const FLAME_LIFE = 0.55;

export function flameReady(distance: number, cooldown: number): boolean {
  return cooldown <= 0 && distance < FLAME_RANGE;
}

export function flameJet(
  enemy: { x: number; y: number; w: number; h: number; facing: number },
  crouched: boolean,
): { x: number; y: number; w: number; h: number } {
  const w = 150;
  const h = 26;
  const y = enemy.y + (crouched ? 8 : 22);
  const x = enemy.facing < 0 ? enemy.x - w + 8 : enemy.x + enemy.w - 8;
  return { x, y, w, h };
}

export function slagPulse(time: number, seed: number): { rise: number; hot: boolean; warn: boolean } {
  const wave = (Math.sin(time * 1.7 + seed) + 1) * 0.5;
  return {
    rise: wave,
    hot: wave > 0.62,
    warn: wave > 0.38 && wave <= 0.62,
  };
}
