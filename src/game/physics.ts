export interface Vec2 {
  x: number;
  y: number;
}

export interface GrappleAnchor {
  id: string;
  x: number;
  y: number;
  kind: "hook" | "girder" | "wall" | "enemy" | "plate" | "barrel";
}

export interface SwingBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rope: number;
  anchorX: number;
  anchorY: number;
}

export const GRAVITY = 2100;
export const PUMP_ACCEL = 1650;
export const MAX_SWING_SPEED = 860;
export const MIN_ROPE = 42;

export function length(x: number, y: number): number {
  return Math.hypot(x, y);
}

export function normalize(x: number, y: number): Vec2 {
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len };
}

export function aimVector(left: boolean, right: boolean, up: boolean): Vec2 {
  const x = (right ? 1 : 0) - (left ? 1 : 0);
  if (up && x !== 0) return normalize(x, -1);
  if (up) return { x: 0, y: -1 };
  if (x !== 0) return { x, y: 0 };
  return { x: 0, y: -1 };
}

export function angleBetween(ax: number, ay: number, bx: number, by: number): number {
  const a = normalize(ax, ay);
  const b = normalize(bx, by);
  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y));
  return Math.acos(dot);
}

export function distancePointToRay(
  px: number,
  py: number,
  ox: number,
  oy: number,
  dx: number,
  dy: number,
): { dist: number; along: number } {
  const dir = normalize(dx, dy);
  const vx = px - ox;
  const vy = py - oy;
  const along = vx * dir.x + vy * dir.y;
  const cx = ox + dir.x * along;
  const cy = oy + dir.y * along;
  return { dist: Math.hypot(px - cx, py - cy), along };
}

export function findGrappleTarget(
  origin: Vec2,
  aim: Vec2,
  anchors: GrappleAnchor[],
  range: number,
  assistAngle = 0.95,
  assistRadius = 120,
): GrappleAnchor | null {
  let best: GrappleAnchor | null = null;
  let bestScore = Infinity;
  const dir = normalize(aim.x, aim.y);

  for (const anchor of anchors) {
    const vx = anchor.x - origin.x;
    const vy = anchor.y - origin.y;
    const dist = Math.hypot(vx, vy);
    if (dist < 18 || dist > range) continue;

    const ang = angleBetween(dir.x, dir.y, vx, vy);
    const ray = distancePointToRay(anchor.x, anchor.y, origin.x, origin.y, dir.x, dir.y);
    const inCone = ang <= assistAngle && ray.along > 0;
    const nearRay = ray.along > 8 && ray.along <= range && ray.dist <= assistRadius;
    if (!inCone && !nearRay) continue;

    const score = ang * 180 + ray.dist * 1.4 + dist * 0.08;
    if (score < bestScore) {
      bestScore = score;
      best = anchor;
    }
  }
  return best;
}

export function isOverheadLatch(playerY: number, anchorY: number): boolean {
  return anchorY < playerY - 36;
}

export function stepPendulum(
  body: SwingBody,
  pump: number,
  dt: number,
  gravity = GRAVITY,
): SwingBody {
  const next = { ...body };
  next.vy += gravity * dt;

  const dx = next.x - next.anchorX;
  const dy = next.y - next.anchorY;
  const len = Math.hypot(dx, dy) || 1;
  // Tangent points toward screen-right when the body hangs below the anchor.
  const tx = dy / len;
  const ty = -dx / len;
  next.vx += tx * pump * PUMP_ACCEL * dt;
  next.vy += ty * pump * PUMP_ACCEL * dt;

  next.x += next.vx * dt;
  next.y += next.vy * dt;

  return constrainRope(next);
}

export function constrainRope(body: SwingBody): SwingBody {
  const next = { ...body };
  const dx = next.x - next.anchorX;
  const dy = next.y - next.anchorY;
  const len = Math.hypot(dx, dy) || 1;
  if (len > next.rope) {
    const nx = dx / len;
    const ny = dy / len;
    next.x = next.anchorX + nx * next.rope;
    next.y = next.anchorY + ny * next.rope;
    const radial = next.vx * nx + next.vy * ny;
    if (radial > 0) {
      next.vx -= radial * nx;
      next.vy -= radial * ny;
    }
  }
  const speed = Math.hypot(next.vx, next.vy);
  if (speed > MAX_SWING_SPEED) {
    next.vx *= MAX_SWING_SPEED / speed;
    next.vy *= MAX_SWING_SPEED / speed;
  }
  return next;
}

export function reelRope(body: SwingBody, reelSpeed: number, dt: number): SwingBody {
  const next = { ...body };
  next.rope = Math.max(MIN_ROPE, next.rope - reelSpeed * dt);
  const dx = next.anchorX - next.x;
  const dy = next.anchorY - next.y;
  const dir = normalize(dx, dy);
  next.vx += dir.x * reelSpeed * 0.35 * dt * 60;
  next.vy += dir.y * reelSpeed * 0.35 * dt * 60;
  return constrainRope(next);
}

export function stepHorizontalPull(
  body: { x: number; y: number; vx: number; vy: number },
  anchor: Vec2,
  reel: boolean,
  dt: number,
  pullSpeed: number,
): { x: number; y: number; vx: number; vy: number } {
  const dx = anchor.x - body.x;
  const dy = anchor.y - body.y;
  const dir = normalize(dx, dy);
  const speed = reel ? pullSpeed * 1.35 : pullSpeed;
  return {
    x: body.x + dir.x * speed * dt,
    y: body.y + dir.y * speed * dt * 0.35,
    vx: dir.x * speed,
    vy: dir.y * speed * 0.35,
  };
}

export function launchFromSwing(body: SwingBody): { vx: number; vy: number } {
  let vx = body.vx * 1.16;
  let vy = body.vy * 1.12;
  if (vy > -80 && Math.abs(vx) > 160) vy -= 150;
  const speed = Math.hypot(vx, vy);
  if (speed > MAX_SWING_SPEED) {
    vx *= MAX_SWING_SPEED / speed;
    vy *= MAX_SWING_SPEED / speed;
  }
  return { vx, vy };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function canMountLedge(
  player: Rect,
  platform: Rect,
  vy: number,
  reeling: boolean,
): boolean {
  const feet = player.y + player.h;
  const horizontally =
    player.x + player.w > platform.x + 6 && player.x < platform.x + platform.w - 6;
  const nearTop = feet >= platform.y - 10 && feet <= platform.y + 28;
  const risingOrReeling = reeling || vy <= 40;
  return horizontally && nearTop && risingOrReeling && player.y < platform.y + 8;
}
