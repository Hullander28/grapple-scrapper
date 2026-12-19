import { overlaps, type Rect } from "./physics";

export const STAND_W = 44;
export const STAND_H = 74;
export const CROUCH_H = 40;
export const STAND_SHOT_LIFT = 54;

export function hurtbox(x: number, feet: number, crouching: boolean): Rect {
  const h = crouching ? CROUCH_H : STAND_H;
  return { x, y: feet - h, w: STAND_W, h };
}

export function standingShotY(feet: number, shotH = 10): number {
  return feet - STAND_SHOT_LIFT - shotH / 2;
}

export function shotHits(box: Rect, shot: Rect): boolean {
  return overlaps(box, shot);
}

export function canStand(x: number, feet: number, solids: Rect[]): boolean {
  const stand = hurtbox(x, feet, false);
  return !solids.some((solid) => overlaps(stand, solid) && solid.y + solid.h > stand.y + 4 && solid.y < feet - CROUCH_H);
}
