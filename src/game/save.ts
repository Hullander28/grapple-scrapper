import { betterRank, type StageRank } from "./ranks";

export type UpgradeId =
  | "tether"
  | "reel"
  | "plasma"
  | "spread"
  | "armor"
  | "overcharge"
  | "thrusters"
  | "slam"
  | "shield"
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
  stageRanks: Record<string, StageRank>;
  endlessBestWave: number;
  endlessBestScore: number;
  musicVolume: number;
  sfxVolume: number;
  hardMode: boolean;
  hardBeatenStages: number[];
  bossRushBestTime: number;
}

const KEY = "grapple-scrapper-save-v1";
const STAGE_IDS = [1, 2, 3, 4, 5];
export const LAST_STAGE = 5;

export const UPGRADE_COSTS: Record<UpgradeId, number> = {
  tether: 18,
  reel: 16,
  plasma: 22,
  spread: 20,
  armor: 18,
  overcharge: 24,
  thrusters: 26,
  slam: 28,
  shield: 30,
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
      thrusters: false,
      slam: false,
      shield: false,
    },
    muted: false,
    touchControls: null,
    cleared: false,
    bestScore: 0,
    score: 0,
    beatenStages: [],
    stageRanks: {},
    endlessBestWave: 0,
    endlessBestScore: 0,
    musicVolume: 0.8,
    sfxVolume: 1,
    hardMode: false,
    hardBeatenStages: [],
    bossRushBestTime: 0,
  };
}

function clampVolume(value: number | undefined, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

export function sanitizeSave(parsed: Partial<SaveData> | null | undefined): SaveData {
  const base = defaultSave();
  if (!parsed) return base;
  const beaten = Array.isArray(parsed.beatenStages)
    ? [...new Set(parsed.beatenStages.filter((id) => STAGE_IDS.includes(id)))].sort((a, b) => a - b)
    : [];
  const hardBeaten = Array.isArray(parsed.hardBeatenStages)
    ? [...new Set(parsed.hardBeatenStages.filter((id) => STAGE_IDS.includes(id)))].sort((a, b) => a - b)
    : [];
  const score = Math.max(0, Math.floor(parsed.score ?? 0));
  const ranks: Record<string, StageRank> = {};
  if (parsed.stageRanks && typeof parsed.stageRanks === "object") {
    for (const id of STAGE_IDS) {
      const rank = parsed.stageRanks[String(id)];
      if (rank === "S" || rank === "A" || rank === "B" || rank === "C") ranks[String(id)] = rank;
    }
  }
  return {
    ...base,
    ...parsed,
    upgrades: { ...base.upgrades, ...(parsed.upgrades ?? {}) },
    unlockedStage: Math.max(1, Math.min(LAST_STAGE, parsed.unlockedStage ?? 1)),
    scrap: Math.max(0, Math.floor(parsed.scrap ?? 0)),
    score,
    bestScore: Math.max(score, Math.max(0, Math.floor(parsed.bestScore ?? 0))),
    beatenStages: beaten,
    stageRanks: ranks,
    endlessBestWave: Math.max(0, Math.floor(parsed.endlessBestWave ?? 0)),
    endlessBestScore: Math.max(0, Math.floor(parsed.endlessBestScore ?? 0)),
    musicVolume: clampVolume(parsed.musicVolume, base.musicVolume),
    sfxVolume: clampVolume(parsed.sfxVolume, base.sfxVolume),
    hardMode: Boolean(parsed.hardMode),
    hardBeatenStages: hardBeaten,
    bossRushBestTime: Math.max(0, Number(parsed.bossRushBestTime) || 0),
    cleared: Boolean(parsed.cleared) || beaten.includes(5),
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
  save.unlockedStage = Math.max(save.unlockedStage, Math.min(LAST_STAGE, stageId + 1));
  if (stageId >= LAST_STAGE) save.cleared = true;
  save.bestScore = Math.max(save.bestScore, save.score);
}

export function recordStageRank(save: SaveData, stageId: number, rank: StageRank): void {
  save.stageRanks[String(stageId)] = betterRank(save.stageRanks[String(stageId)], rank);
}

export function recordEndless(save: SaveData, wave: number, score: number): void {
  save.endlessBestWave = Math.max(save.endlessBestWave, wave);
  save.endlessBestScore = Math.max(save.endlessBestScore, score);
}

export function canSelectStage(save: SaveData, stageId: number): boolean {
  return stageId >= 1 && stageId <= LAST_STAGE && stageId <= save.unlockedStage;
}

export function markHardBeaten(save: SaveData, stageId: number): void {
  if (!STAGE_IDS.includes(stageId)) return;
  if (!save.hardBeatenStages.includes(stageId)) save.hardBeatenStages.push(stageId);
  save.hardBeatenStages.sort((a, b) => a - b);
}

export function recordBossRushTime(save: SaveData, time: number): void {
  if (time <= 0) return;
  save.bossRushBestTime = save.bossRushBestTime > 0 ? Math.min(save.bossRushBestTime, time) : time;
}

export function resetProgress(save: SaveData): SaveData {
  const next = defaultSave();
  next.muted = save.muted;
  next.touchControls = save.touchControls;
  next.musicVolume = save.musicVolume;
  next.sfxVolume = save.sfxVolume;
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
