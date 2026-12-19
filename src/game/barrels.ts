import { overlaps, type Rect } from "./physics";
import { STAND_H, CROUCH_H } from "./crouch";

export const BARREL_W = 32;
export const BARREL_H = 52;

export function barrelBox(platformY: number, x: number): Rect {
  return { x, y: platformY - BARREL_H, w: BARREL_W, h: BARREL_H };
}

export function barrelShotHits(shot: Rect, barrel: Rect): boolean {
  const padded = { x: barrel.x - 4, y: barrel.y - 8, w: barrel.w + 8, h: barrel.h + 10 };
  return overlaps(shot, padded);
}

export function standingShotHitsBarrel(platformY: number, barrelX: number, playerX: number, facing: number): boolean {
  const playerY = platformY - STAND_H;
  const shot = {
    x: playerX + (facing > 0 ? 44 : -8),
    y: playerY + 28,
    w: 12,
    h: 6,
  };
  return barrelShotHits(shot, barrelBox(platformY, barrelX));
}

export function crouchShotHitsBarrel(platformY: number, barrelX: number, playerX: number, facing: number): boolean {
  const playerY = platformY - CROUCH_H;
  const shot = {
    x: playerX + (facing > 0 ? 44 : -8),
    y: playerY + 12,
    w: 12,
    h: 6,
  };
  return barrelShotHits(shot, barrelBox(platformY, barrelX));
}
