import { hurtbox, standingShotY } from "./crouch";
import { overlaps, type Rect } from "./physics";

export const SNIPER_TELEGRAPH = 0.7;
export const SNIPER_RANGE = 620;
export const SNIPER_SHOT_SPEED = 540;
export const SNIPER_SHOT_H = 8;

export function sniperReady(distance: number, cooldown: number): boolean {
  return cooldown <= 0 && distance < SNIPER_RANGE;
}

export function sniperShotY(feet: number): number {
  return standingShotY(feet, SNIPER_SHOT_H);
}

export function sniperShotRect(x: number, feet: number): Rect {
  return { x, y: sniperShotY(feet), w: 28, h: SNIPER_SHOT_H };
}

export function crouchDodgesSniper(x: number, feet: number, shot: Rect): boolean {
  return !overlaps(hurtbox(x, feet, true), shot);
}

export function standHitBySniper(x: number, feet: number, shot: Rect): boolean {
  return overlaps(hurtbox(x, feet, false), shot);
}

export function jumpClearsSniper(playerY: number, playerH: number, shot: Rect): boolean {
  return playerY + playerH < shot.y - 2;
}
