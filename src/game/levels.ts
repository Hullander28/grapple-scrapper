export type EnemyKind = "scout" | "riot" | "hover" | "flame" | "furnace" | "sniper";

export interface PlatformDef {
  x: number;
  y: number;
  w: number;
  h: number;
  baseX?: number;
  baseY?: number;
  moveX?: number;
  moveY?: number;
  moveSpeed?: number;
}

export interface HookDef {
  x: number;
  y: number;
}

export interface EnemyDef {
  kind: EnemyKind;
  x: number;
  y: number;
}

export interface PickupDef {
  x: number;
  y: number;
  secret?: boolean;
}

export interface HazardDef {
  kind: "crusher" | "lava" | "slag" | "turbine" | "laser";
  x: number;
  y: number;
  w: number;
  h: number;
  travel?: number;
}

export interface CacheDef {
  x: number;
  y: number;
}

export interface StageDef {
  id: number;
  name: string;
  width: number;
  height: number;
  startX: number;
  startY: number;
  platforms: PlatformDef[];
  hooks: HookDef[];
  enemies: EnemyDef[];
  pickups: PickupDef[];
  hazards: HazardDef[];
  checkpoints: { x: number; y: number }[];
  barrels: { x: number; y: number }[];
  caches: CacheDef[];
  exitX: number;
  boss?: boolean;
  foundry?: boolean;
  dreadnought?: boolean;
}

export const STAGES: StageDef[] = [
  {
    id: 1,
    name: "FLOATING JUNKYARD",
    width: 5600,
    height: 900,
    startX: 90,
    startY: 560,
    exitX: 5380,
    platforms: [
      { x: 0, y: 620, w: 560, h: 54 },
      { x: 820, y: 620, w: 460, h: 54 },
      { x: 1460, y: 560, w: 400, h: 54 },
      { x: 2040, y: 620, w: 520, h: 54 },
      { x: 2480, y: 430, w: 260, h: 48 },
      { x: 2740, y: 620, w: 480, h: 54 },
      { x: 3400, y: 560, w: 380, h: 54 },
      { x: 3960, y: 620, w: 500, h: 54 },
      { x: 4640, y: 540, w: 340, h: 54 },
      { x: 5140, y: 620, w: 460, h: 54 },
    ],
    hooks: [
      { x: 690, y: 340 },
      { x: 1360, y: 300 },
      { x: 1760, y: 280 },
      { x: 2360, y: 250 },
      { x: 2620, y: 180 },
      { x: 3120, y: 320 },
      { x: 3680, y: 280 },
      { x: 4300, y: 300 },
      { x: 4900, y: 270 },
    ],
    enemies: [
      { kind: "scout", x: 980, y: 620 },
      { kind: "scout", x: 1620, y: 560 },
      { kind: "riot", x: 2260, y: 620 },
      { kind: "hover", x: 2920, y: 430 },
      { kind: "scout", x: 3560, y: 560 },
      { kind: "riot", x: 4180, y: 620 },
      { kind: "hover", x: 4780, y: 400 },
    ],
    pickups: [
      { x: 300, y: 560 },
      { x: 1100, y: 560 },
      { x: 2560, y: 370, secret: true },
      { x: 2620, y: 370, secret: true },
      { x: 3600, y: 500 },
      { x: 4700, y: 480 },
    ],
    hazards: [
      { kind: "crusher", x: 1680, y: 250, w: 70, h: 90, travel: 180 },
    ],
    checkpoints: [
      { x: 1500, y: 560 },
      { x: 2860, y: 620 },
      { x: 3460, y: 560 },
    ],
    barrels: [
      { x: 900, y: 620 },
      { x: 2140, y: 620 },
      { x: 4080, y: 620 },
    ],
    caches: [
      { x: 1760, y: 250 },
      { x: 2620, y: 150 },
      { x: 4300, y: 270 },
    ],
  },
  {
    id: 2,
    name: "CRANE SKY-BRIDGES",
    width: 5400,
    height: 1280,
    startX: 80,
    startY: 980,
    exitX: 5180,
    platforms: [
      { x: 0, y: 1040, w: 480, h: 54 },
      { x: 700, y: 900, w: 300, h: 50 },
      { x: 1180, y: 760, w: 280, h: 50 },
      { x: 1640, y: 640, w: 320, h: 50 },
      { x: 2140, y: 780, w: 360, h: 50 },
      { x: 2680, y: 620, w: 300, h: 50 },
      { x: 3160, y: 500, w: 280, h: 50 },
      { x: 3600, y: 680, w: 340, h: 50 },
      { x: 4120, y: 820, w: 320, h: 50 },
      { x: 4620, y: 700, w: 280, h: 50 },
      { x: 5040, y: 860, w: 360, h: 54 },
      { x: 1900, y: 420, w: 220, h: 46 },
    ],
    hooks: [
      { x: 580, y: 760 },
      { x: 980, y: 620 },
      { x: 1460, y: 500 },
      { x: 1960, y: 360 },
      { x: 2040, y: 500 },
      { x: 2480, y: 460 },
      { x: 2960, y: 340 },
      { x: 3400, y: 280 },
      { x: 3900, y: 400 },
      { x: 4380, y: 520 },
      { x: 4860, y: 460 },
    ],
    enemies: [
      { kind: "hover", x: 760, y: 760 },
      { kind: "scout", x: 1280, y: 760 },
      { kind: "riot", x: 1760, y: 640 },
      { kind: "hover", x: 2300, y: 620 },
      { kind: "scout", x: 2780, y: 620 },
      { kind: "riot", x: 3280, y: 500 },
      { kind: "hover", x: 3720, y: 520 },
      { kind: "riot", x: 4240, y: 820 },
      { kind: "hover", x: 4740, y: 540 },
    ],
    pickups: [
      { x: 240, y: 980 },
      { x: 780, y: 840 },
      { x: 1960, y: 360, secret: true },
      { x: 2020, y: 360, secret: true },
      { x: 3240, y: 440 },
      { x: 4700, y: 640 },
    ],
    hazards: [
      { kind: "crusher", x: 1500, y: 420, w: 74, h: 100, travel: 160 },
      { kind: "crusher", x: 3480, y: 300, w: 74, h: 100, travel: 180 },
    ],
    checkpoints: [
      { x: 1680, y: 640 },
      { x: 2780, y: 620 },
      { x: 3640, y: 680 },
    ],
    barrels: [
      { x: 1240, y: 760 },
      { x: 2720, y: 620 },
      { x: 4180, y: 820 },
    ],
    caches: [
      { x: 1460, y: 470 },
      { x: 1960, y: 330 },
      { x: 3400, y: 250 },
    ],
  },
  {
    id: 3,
    name: "SMELTER CORE",
    width: 6200,
    height: 1100,
    startX: 80,
    startY: 820,
    exitX: 6000,
    boss: true,
    platforms: [
      { x: 0, y: 880, w: 520, h: 54 },
      { x: 760, y: 820, w: 340, h: 50 },
      { x: 1280, y: 760, w: 320, h: 50 },
      { x: 1780, y: 860, w: 380, h: 50 },
      { x: 2340, y: 720, w: 300, h: 50 },
      { x: 2820, y: 820, w: 360, h: 50 },
      { x: 3360, y: 700, w: 300, h: 50 },
      { x: 3840, y: 800, w: 420, h: 54 },
      { x: 4500, y: 860, w: 1500, h: 60 },
    ],
    hooks: [
      { x: 640, y: 560 },
      { x: 1120, y: 500 },
      { x: 1600, y: 480 },
      { x: 2100, y: 540 },
      { x: 2600, y: 440 },
      { x: 3100, y: 500 },
      { x: 3600, y: 420 },
      { x: 4780, y: 420 },
      { x: 5120, y: 340 },
      { x: 5460, y: 420 },
      { x: 5720, y: 360 },
    ],
    enemies: [
      { kind: "scout", x: 880, y: 820 },
      { kind: "riot", x: 1400, y: 760 },
      { kind: "hover", x: 1900, y: 640 },
      { kind: "riot", x: 2460, y: 720 },
      { kind: "hover", x: 2960, y: 620 },
      { kind: "scout", x: 3480, y: 700 },
      { kind: "riot", x: 4000, y: 800 },
    ],
    pickups: [
      { x: 260, y: 820 },
      { x: 1360, y: 700 },
      { x: 2500, y: 660, secret: true },
      { x: 3420, y: 640 },
    ],
    hazards: [
      { kind: "lava", x: 520, y: 980, w: 240, h: 80 },
      { kind: "lava", x: 1100, y: 980, w: 180, h: 80 },
      { kind: "lava", x: 1600, y: 980, w: 180, h: 80 },
      { kind: "crusher", x: 2160, y: 420, w: 80, h: 110, travel: 170 },
      { kind: "lava", x: 3180, y: 980, w: 180, h: 80 },
      { kind: "lava", x: 4700, y: 980, w: 220, h: 70 },
      { kind: "lava", x: 5300, y: 980, w: 220, h: 70 },
    ],
    checkpoints: [
      { x: 1320, y: 760 },
      { x: 3000, y: 820 },
      { x: 4560, y: 860 },
    ],
    barrels: [
      { x: 1340, y: 760 },
      { x: 2920, y: 820 },
      { x: 3920, y: 800 },
    ],
    caches: [
      { x: 1600, y: 450 },
      { x: 2600, y: 410 },
      { x: 5120, y: 310 },
    ],
  },
  {
    id: 4,
    name: "MOLTEN FOUNDRY",
    width: 6400,
    height: 1100,
    startX: 80,
    startY: 820,
    exitX: 6180,
    boss: true,
    foundry: true,
    platforms: [
      { x: 0, y: 880, w: 540, h: 54 },
      { x: 760, y: 820, w: 360, h: 50 },
      { x: 1300, y: 760, w: 320, h: 50 },
      { x: 1800, y: 860, w: 380, h: 50 },
      { x: 2360, y: 720, w: 300, h: 50 },
      { x: 2840, y: 820, w: 380, h: 50 },
      { x: 3400, y: 700, w: 300, h: 50 },
      { x: 3880, y: 800, w: 420, h: 54 },
      { x: 4480, y: 860, w: 1920, h: 60 },
    ],
    hooks: [
      { x: 640, y: 560 },
      { x: 1140, y: 500 },
      { x: 1620, y: 470 },
      { x: 2140, y: 530 },
      { x: 2620, y: 430 },
      { x: 3140, y: 490 },
      { x: 3640, y: 410 },
      { x: 4780, y: 420 },
      { x: 5180, y: 340 },
      { x: 5560, y: 420 },
      { x: 5900, y: 360 },
    ],
    enemies: [
      { kind: "flame", x: 900, y: 820 },
      { kind: "riot", x: 1420, y: 760 },
      { kind: "hover", x: 1920, y: 640 },
      { kind: "flame", x: 2480, y: 720 },
      { kind: "hover", x: 3000, y: 620 },
      { kind: "scout", x: 3520, y: 700 },
      { kind: "flame", x: 4040, y: 800 },
    ],
    pickups: [
      { x: 260, y: 820 },
      { x: 1380, y: 700 },
      { x: 3460, y: 640 },
    ],
    hazards: [
      { kind: "slag", x: 540, y: 980, w: 220, h: 80 },
      { kind: "slag", x: 1120, y: 980, w: 180, h: 80 },
      { kind: "slag", x: 1620, y: 980, w: 180, h: 80 },
      { kind: "crusher", x: 2180, y: 400, w: 84, h: 110, travel: 180 },
      { kind: "slag", x: 3220, y: 980, w: 180, h: 80 },
      { kind: "slag", x: 4300, y: 980, w: 180, h: 70 },
      { kind: "crusher", x: 5000, y: 360, w: 90, h: 120, travel: 190 },
    ],
    checkpoints: [
      { x: 1340, y: 760 },
      { x: 3040, y: 820 },
      { x: 4560, y: 860 },
    ],
    barrels: [
      { x: 1360, y: 760 },
      { x: 2940, y: 820 },
      { x: 3960, y: 800 },
    ],
    caches: [
      { x: 1620, y: 440 },
      { x: 2620, y: 400 },
      { x: 5180, y: 310 },
    ],
  },
  {
    id: 5,
    name: "SKY DREADNOUGHT",
    width: 7000,
    height: 1100,
    startX: 80,
    startY: 820,
    exitX: 6780,
    boss: true,
    dreadnought: true,
    platforms: [
      { x: 0, y: 880, w: 520, h: 54 },
      { x: 740, y: 800, w: 300, h: 48, moveX: 70, moveSpeed: 1.1 },
      { x: 1220, y: 740, w: 320, h: 50 },
      { x: 1720, y: 840, w: 340, h: 50, moveY: 46, moveSpeed: 1.3 },
      { x: 2240, y: 700, w: 300, h: 48 },
      { x: 2720, y: 820, w: 360, h: 50, moveX: 80, moveSpeed: 0.95 },
      { x: 3260, y: 680, w: 300, h: 48 },
      { x: 3740, y: 800, w: 380, h: 52, moveY: 40, moveSpeed: 1.15 },
      { x: 4300, y: 860, w: 420, h: 54 },
      { x: 4920, y: 860, w: 2080, h: 60 },
    ],
    hooks: [
      { x: 640, y: 540 },
      { x: 1080, y: 480 },
      { x: 1560, y: 450 },
      { x: 2060, y: 500 },
      { x: 2540, y: 410 },
      { x: 3060, y: 470 },
      { x: 3560, y: 390 },
      { x: 4080, y: 470 },
      { x: 5280, y: 420 },
      { x: 5680, y: 340 },
      { x: 6080, y: 420 },
      { x: 6460, y: 360 },
    ],
    enemies: [
      { kind: "sniper", x: 900, y: 800 },
      { kind: "scout", x: 1360, y: 740 },
      { kind: "sniper", x: 1860, y: 840 },
      { kind: "hover", x: 2380, y: 540 },
      { kind: "sniper", x: 2860, y: 820 },
      { kind: "riot", x: 3400, y: 680 },
      { kind: "sniper", x: 3900, y: 800 },
      { kind: "hover", x: 4460, y: 620 },
    ],
    pickups: [
      { x: 240, y: 820 },
      { x: 1300, y: 680 },
      { x: 3320, y: 620 },
      { x: 4380, y: 800 },
    ],
    hazards: [
      { kind: "turbine", x: 560, y: 980, w: 160, h: 70 },
      { kind: "laser", x: 1540, y: 700, w: 160, h: 18 },
      { kind: "turbine", x: 2080, y: 980, w: 150, h: 70 },
      { kind: "laser", x: 3580, y: 620, w: 150, h: 18 },
      { kind: "turbine", x: 4560, y: 980, w: 170, h: 70 },
    ],
    checkpoints: [
      { x: 1280, y: 740 },
      { x: 3300, y: 680 },
      { x: 5000, y: 860 },
    ],
    barrels: [
      { x: 1320, y: 740 },
      { x: 2820, y: 820 },
      { x: 4420, y: 860 },
    ],
    caches: [
      { x: 1560, y: 420 },
      { x: 2540, y: 380 },
      { x: 5680, y: 310 },
    ],
  },
];

export const BOSS_RUSH_ARENAS: StageDef[] = [
  {
    ...STAGES[2],
    name: "BOSS RUSH  ·  REACTOR CORE",
    startX: 4680,
    startY: 786,
    enemies: [],
    pickups: [],
    barrels: [{ x: 5000, y: 860 }],
    caches: [],
    checkpoints: [],
    hazards: STAGES[2].hazards.filter((hazard) => hazard.x > 4500),
  },
  {
    ...STAGES[3],
    name: "BOSS RUSH  ·  FURNACE CORE",
    startX: 4680,
    startY: 786,
    enemies: [],
    pickups: [],
    barrels: [{ x: 5000, y: 860 }],
    caches: [],
    checkpoints: [],
    hazards: STAGES[3].hazards.filter((hazard) => hazard.x > 4300),
  },
  {
    ...STAGES[4],
    name: "BOSS RUSH  ·  DREADNOUGHT",
    startX: 5120,
    startY: 786,
    enemies: [],
    pickups: [],
    barrels: [{ x: 5400, y: 860 }],
    caches: [],
    checkpoints: [],
    hazards: STAGES[4].hazards.filter((hazard) => hazard.x > 4500),
  },
];

export const ENDLESS_ARENA: StageDef = {
  id: 0,
  name: "ENDLESS SCRAPYARD",
  width: 1280,
  height: 900,
  startX: 180,
  startY: 546,
  exitX: 9999,
  platforms: [
    { x: 0, y: 620, w: 1280, h: 54 },
    { x: 180, y: 460, w: 220, h: 40 },
    { x: 880, y: 460, w: 220, h: 40 },
    { x: 500, y: 340, w: 280, h: 40 },
  ],
  hooks: [
    { x: 280, y: 220 },
    { x: 520, y: 180 },
    { x: 760, y: 180 },
    { x: 1000, y: 220 },
  ],
  enemies: [],
  pickups: [],
  hazards: [],
  checkpoints: [],
  barrels: [
    { x: 420, y: 620 },
    { x: 820, y: 620 },
  ],
  caches: [],
};

