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
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = defaultSave();
    return {
      ...base,
      ...parsed,
      upgrades: { ...base.upgrades, ...(parsed.upgrades ?? {}) },
      unlockedStage: Math.max(1, Math.min(3, parsed.unlockedStage ?? 1)),
      scrap: Math.max(0, parsed.scrap ?? 0),
    };
  } catch {
    return defaultSave();
  }
}

export function writeSave(data: SaveData): void {
  localStorage.setItem(KEY, JSON.stringify(data));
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
