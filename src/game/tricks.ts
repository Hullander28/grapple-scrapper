export const MAGNET_RANGE = 240;
export const MAGNET_PULL = 520;
export const KICK_SPEED = 400;
export const KICK_DAMAGE = 3;
export const KICK_WINDOW = 0.28;
export const BARREL_RADIUS = 150;
export const BARREL_DAMAGE = 3;
export const BARREL_SCRAP = 3;

export interface BoltSpot {
  x: number;
  y: number;
  taken?: boolean;
}

export function nearestMagnetBolt(
  origin: { x: number; y: number },
  bolts: BoltSpot[],
  range = MAGNET_RANGE,
): number {
  let best = -1;
  let bestDist = range;
  bolts.forEach((bolt, index) => {
    if (bolt.taken) return;
    const dist = Math.hypot(bolt.x - origin.x, bolt.y - origin.y);
    if (dist < bestDist) {
      best = index;
      bestDist = dist;
    }
  });
  return best;
}

export function pullBolt(
  bolt: { x: number; y: number },
  target: { x: number; y: number },
  dt: number,
  speed = MAGNET_PULL,
): { x: number; y: number; arrived: boolean } {
  const dx = target.x - bolt.x;
  const dy = target.y - bolt.y;
  const dist = Math.hypot(dx, dy) || 1;
  if (dist <= 22) return { x: target.x, y: target.y, arrived: true };
  const step = Math.min(dist, speed * dt);
  return {
    x: bolt.x + (dx / dist) * step,
    y: bolt.y + (dy / dist) * step,
    arrived: false,
  };
}

export function swingKickReady(speed: number, window: number): boolean {
  return window > 0 || speed >= KICK_SPEED;
}

export function kickKnockback(facing: number): { vx: number; vy: number } {
  return { vx: facing * 280, vy: -160 };
}

export function barrelBlastHits(
  barrel: { x: number; y: number },
  target: { x: number; y: number; w: number; h: number },
  radius = BARREL_RADIUS,
): boolean {
  const cx = target.x + target.w / 2;
  const cy = target.y + target.h / 2;
  return Math.hypot(cx - barrel.x, cy - barrel.y) <= radius;
}

export function flingBarrel(facing: number): { vx: number; vy: number } {
  return { vx: facing * 560, vy: -180 };
}
