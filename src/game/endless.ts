import type { EnemyKind } from "./levels";

export interface EndlessSpawn {
  kind: EnemyKind;
  x: number;
  y: number;
}

export function isMiniBossWave(wave: number): boolean {
  return wave > 0 && wave % 5 === 0;
}

export function endlessWaveSpawns(wave: number): EndlessSpawn[] {
  const count = Math.min(8, 1 + Math.floor((wave + 1) * 0.7));
  const kinds: EnemyKind[] = ["scout", "hover", "riot", "flame"];
  const spawns: EndlessSpawn[] = [];
  for (let i = 0; i < count; i++) {
    const kind = kinds[(wave + i) % kinds.length];
    const side = i % 2 === 0 ? 80 + (i % 3) * 40 : 1180 - (i % 3) * 40;
    spawns.push({ kind, x: side, y: kind === "hover" ? 400 : 620 });
  }
  if (isMiniBossWave(wave)) {
    spawns.push({ kind: "furnace", x: 980, y: 620 });
  }
  return spawns;
}

export function endlessWaveBonus(wave: number): number {
  return 4 + wave;
}

export function endlessRepairDue(wave: number): boolean {
  return wave > 0 && wave % 3 === 0;
}
