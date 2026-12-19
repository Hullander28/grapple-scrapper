export interface CraneCable {
  x: number;
  top: number;
  bottom: number;
  length: number;
}

export function craneRailY(cameraY: number): number {
  return cameraY + 64;
}

export function hookCable(hookX: number, hookY: number, cameraY: number): CraneCable {
  const rail = craneRailY(cameraY);
  const top = Math.min(rail, hookY - 42);
  const bottom = hookY + 8;
  return {
    x: hookX,
    top,
    bottom,
    length: Math.max(24, bottom - top),
  };
}

export function cableReachesHook(cable: CraneCable, hookY: number): boolean {
  return cable.bottom >= hookY && cable.length >= 24 && cable.top < hookY;
}
