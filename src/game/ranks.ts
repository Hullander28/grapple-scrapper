export type StageRank = "S" | "A" | "B" | "C";

export interface RankInput {
  time: number;
  secrets: number;
  secretTotal: number;
  maxCombo: number;
  damageTaken: number;
  score: number;
}

const RANK_ORDER: StageRank[] = ["C", "B", "A", "S"];

export function rankStage(input: RankInput): StageRank {
  let points = 0;
  if (input.time <= 75) points += 3;
  else if (input.time <= 110) points += 2;
  else if (input.time <= 150) points += 1;
  if (input.secretTotal > 0 && input.secrets >= input.secretTotal) points += 3;
  else if (input.secrets > 0) points += 1;
  if (input.maxCombo >= 5) points += 3;
  else if (input.maxCombo >= 3) points += 2;
  else if (input.maxCombo >= 2) points += 1;
  if (input.damageTaken <= 0) points += 3;
  else if (input.damageTaken <= 2) points += 2;
  else if (input.damageTaken <= 4) points += 1;
  if (input.score >= 80) points += 2;
  else if (input.score >= 40) points += 1;
  if (points >= 12) return "S";
  if (points >= 9) return "A";
  if (points >= 5) return "B";
  return "C";
}

export function betterRank(current: StageRank | undefined, next: StageRank): StageRank {
  if (!current) return next;
  return RANK_ORDER.indexOf(next) > RANK_ORDER.indexOf(current) ? next : current;
}
