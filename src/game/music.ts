export type MusicTheme = "title" | "stage1" | "stage2" | "stage3" | "stage4" | "stage5" | "shop" | "boss" | "endless";

export interface MusicStep {
  bass: number;
  lead: number;
  drum: boolean;
  hat: boolean;
}

const TRACKS: Record<MusicTheme, { bass: number[]; lead: number[]; tempo: number }> = {
  title: { bass: [73, 73, 82, 65], lead: [330, 392, 440, 392, 349, 330, 294, 330], tempo: 150 },
  stage1: { bass: [82, 82, 98, 73], lead: [392, 440, 494, 440, 392, 330, 349, 392], tempo: 132 },
  stage2: { bass: [65, 73, 82, 73], lead: [349, 392, 440, 523, 440, 392, 349, 330], tempo: 126 },
  stage3: { bass: [55, 55, 62, 49], lead: [262, 311, 330, 311, 294, 262, 247, 262], tempo: 120 },
  stage4: { bass: [49, 49, 55, 46, 49, 58], lead: [196, 0, 233, 220, 196, 175, 165, 175], tempo: 112 },
  stage5: { bass: [65, 73, 82, 98, 82, 73], lead: [392, 494, 523, 587, 523, 494, 440, 494], tempo: 144 },
  shop: { bass: [98, 123, 110, 87], lead: [392, 440, 494, 440, 392, 330, 349, 392], tempo: 160 },
  boss: { bass: [55, 55, 65, 49], lead: [220, 0, 262, 247, 220, 196, 175, 196], tempo: 108 },
  endless: { bass: [62, 62, 73, 55, 62, 82], lead: [247, 294, 330, 294, 262, 247, 220, 247], tempo: 104 },
};

export function musicTempo(theme: MusicTheme): number {
  return TRACKS[theme].tempo;
}

export function musicStep(theme: MusicTheme, step: number): MusicStep {
  const track = TRACKS[theme];
  return {
    bass: track.bass[step % track.bass.length],
    lead: track.lead[step % track.lead.length],
    drum: step % 2 === 0,
    hat: step % 2 === 1,
  };
}

export function stageTheme(stageId: number, boss: boolean, endless: boolean): MusicTheme {
  if (endless) return "endless";
  if (boss) return "boss";
  if (stageId === 2) return "stage2";
  if (stageId === 3) return "stage3";
  if (stageId === 4) return "stage4";
  if (stageId === 5) return "stage5";
  return "stage1";
}
