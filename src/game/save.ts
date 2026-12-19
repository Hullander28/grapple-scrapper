export type UpgradeId =
  | "tether"
  | "reel"
  | "plasma"
  | "spread"
  | "armor"
  | "overcharge"
  | "repair";

export interface SaveData {
  unlockedStage: number;
  scrap: number;
  upgrades: Record<Exclude<UpgradeId, "repair">, boolean>;
  muted: boolean;
  touchControls: boolean | null;
  cleared: boolean;
  bestScore: number;
  score: number;
  beatenStages: number[];
}

const KEY = "grapple-scrapper-save-v1";

export const UPGRADE_COSTS: Record<UpgradeId, number> = {
  tether: 18,
  reel: 16,
  plasma: 22,
  spread: 20,
  armor: 18,
  overcharge: 24,
  repair: 8,
};

export function defaultSave(): SaveData {
  return {
    unlockedStage: 1,
    scrap: 0,
    upgrades: {
      tether: false,
      reel: false,
      plasma: false,
      spread: false,
      armor: false,
      overcharge: false,
    },
    muted: false,
    touchControls: null,
    cleared: false,
    bestScore: 0,
    score: 0,
    beatenStages: [],
  };
}

export function sanitizeSave(parsed: Partial<SaveData> | null | undefined): SaveData {
  const base = defaultSave();
  if (!parsed) return base;
  const beaten = Array.isArray(parsed.beatenStages)
    ? [...new Set(parsed.beatenStages.filter((id) => id === 1 || id === 2 || id === 3))].sort()
    : [];
  const score = Math.max(0, Math.floor(parsed.score ?? 0));
  return {
    ...base,
    ...parsed,
    upgrades: { ...base.upgrades, ...(parsed.upgrades ?? {}) },
    unlockedStage: Math.max(1, Math.min(3, parsed.unlockedStage ?? 1)),
    scrap: Math.max(0, Math.floor(parsed.scrap ?? 0)),
    score,
    bestScore: Math.max(score, Math.max(0, Math.floor(parsed.bestScore ?? 0))),
    beatenStages: beaten,
    cleared: Boolean(parsed.cleared) || beaten.includes(3),
  };
}

export function loadSave(storage: Pick<Storage, "getItem"> = localStorage): SaveData {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return defaultSave();
    return sanitizeSave(JSON.parse(raw) as Partial<SaveData>);
  } catch {
    return defaultSave();
  }
}

export function writeSave(data: SaveData, storage: Pick<Storage, "setItem"> = localStorage): void {
  storage.setItem(KEY, JSON.stringify(sanitizeSave(data)));
}

export function addScore(save: SaveData, amount: number): void {
  if (amount <= 0) return;
  save.score += amount;
  save.scrap += amount;
  save.bestScore = Math.max(save.bestScore, save.score);
}

export function markStageBeaten(save: SaveData, stageId: number): void {
  if (!save.beatenStages.includes(stageId)) save.beatenStages.push(stageId);
  save.beatenStages.sort();
  save.unlockedStage = Math.max(save.unlockedStage, Math.min(3, stageId + 1));
  if (stageId >= 3) save.cleared = true;
  save.bestScore = Math.max(save.bestScore, save.score);
}

export function canSelectStage(save: SaveData, stageId: number): boolean {
  return stageId >= 1 && stageId <= 3 && stageId <= save.unlockedStage;
}

export function resetProgress(save: SaveData): SaveData {
  const next = defaultSave();
  next.muted = save.muted;
  next.touchControls = save.touchControls;
  return next;
}

export function hasProgress(save: SaveData): boolean {
  return save.unlockedStage > 1 || save.scrap > 0 || save.score > 0 || save.beatenStages.length > 0 || Object.values(save.upgrades).some(Boolean);
}

export function maxHealth(save: SaveData): number {
  return save.upgrades.armor ? 6 : 4;
}

export function tetherRange(save: SaveData): number {
  return save.upgrades.tether ? 430 : 330;
}

export function reelSpeed(save: SaveData): number {
  return save.upgrades.reel ? 340 : 230;
}
