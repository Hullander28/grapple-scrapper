export interface GameAssets {
  heroIdle: HTMLImageElement;
  heroRun: HTMLImageElement;
  heroRunFrames: HTMLImageElement[];
  heroSwing: HTMLImageElement;
  heroFire: HTMLImageElement;
  heroCrouch: HTMLImageElement;
  heroCrouchFire: HTMLImageElement;
  scout: HTMLImageElement;
  riot: HTMLImageElement;
  riotOpen: HTMLImageElement;
  shield: HTMLImageElement;
  hover: HTMLImageElement;
  boss: HTMLImageElement;
  flame: HTMLImageElement;
  furnace: HTMLImageElement;
  sniper: HTMLImageElement;
  dreadnoughtBoss: HTMLImageElement;
  girder: HTMLImageElement;
  hook: HTMLImageElement;
  claw: HTMLImageElement;
  bolt: HTMLImageElement;
  burst: HTMLImageElement;
  sky: HTMLImageElement;
  foundry: HTMLImageElement;
  dreadnought: HTMLImageElement;
  shop: HTMLImageElement;
}

const FILES: Record<Exclude<keyof GameAssets, "heroRunFrames">, string> = {
  heroIdle: "hero_idle.png",
  heroRun: "hero_run.png",
  heroSwing: "hero_swing.png",
  heroFire: "hero_fire.png",
  heroCrouch: "hero_crouch.png",
  heroCrouchFire: "hero_crouch_fire.png",
  scout: "mech_scout.png",
  riot: "mech_riot.png",
  riotOpen: "mech_riot_open.png",
  shield: "riot_shield.png",
  hover: "mech_hover.png",
  boss: "mech_boss.png",
  flame: "mech_flame.png",
  furnace: "mech_furnace.png",
  sniper: "mech_sniper.png",
  dreadnoughtBoss: "mech_dreadnought.png",
  girder: "girder.png",
  hook: "hook.png",
  claw: "claw.png",
  bolt: "bolt.png",
  burst: "burst.png",
  sky: "sky.jpg",
  foundry: "foundry.jpg",
  dreadnought: "dreadnought.jpg",
  shop: "shop.jpg",
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

export async function loadAssets(): Promise<GameAssets> {
  const entries = await Promise.all(
    (Object.keys(FILES) as (keyof typeof FILES)[]).map(async (key) => {
      const img = await loadImage(`./assets/${FILES[key]}`);
      return [key, img] as const;
    }),
  );
  const assets = Object.fromEntries(entries) as unknown as GameAssets;
  assets.heroRunFrames = await Promise.all(
    [0, 1, 2, 3, 4, 5].map((index) => loadImage(`./assets/hero_run_${index}.png`)),
  );
  return assets;
}
