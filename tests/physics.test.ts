import { describe, expect, it } from "vitest";
import {
  aimVector,
  canMountLedge,
  constrainRope,
  findGrappleTarget,
  isOverheadLatch,
  launchFromSwing,
  reelRope,
  stepPendulum,
  type GrappleAnchor,
} from "../src/game/physics";

const anchors: GrappleAnchor[] = [
  { id: "hook-a", x: 200, y: 40, kind: "hook" },
  { id: "hook-b", x: 360, y: 80, kind: "hook" },
  { id: "wall", x: 40, y: 180, kind: "wall" },
];

describe("grapple targeting", () => {
  it("locks the overhead hook when aiming up", () => {
    const hit = findGrappleTarget({ x: 200, y: 220 }, aimVector(false, false, true), anchors, 320);
    expect(hit?.id).toBe("hook-a");
  });

  it("uses aim assist for a near-miss diagonal shot", () => {
    const hit = findGrappleTarget({ x: 300, y: 240 }, { x: 0.7, y: -0.7 }, anchors, 320, 0.5, 50);
    expect(hit?.id).toBe("hook-b");
  });

  it("catches a nearby hook with widened aim assist", () => {
    const hit = findGrappleTarget({ x: 540, y: 570 }, { x: 0, y: -1 }, [
      { id: "gap-hook", x: 690, y: 376, kind: "hook" },
    ], 330);
    expect(hit?.id).toBe("gap-hook");
  });

  it("returns null when nothing is in range", () => {
    const hit = findGrappleTarget({ x: 10, y: 400 }, { x: 0, y: -1 }, anchors, 80);
    expect(hit).toBeNull();
  });

  it("treats a high anchor as an overhead latch", () => {
    expect(isOverheadLatch(220, 40)).toBe(true);
    expect(isOverheadLatch(180, 170)).toBe(false);
  });
});

describe("pendulum swing", () => {
  it("keeps the body on the rope after a gravity step", () => {
    const next = stepPendulum(
      { x: 200, y: 180, vx: 40, vy: 0, rope: 140, anchorX: 200, anchorY: 40 },
      0,
      1 / 60,
    );
    const dist = Math.hypot(next.x - 200, next.y - 40);
    expect(dist).toBeLessThanOrEqual(140.01);
  });

  it("builds speed when pumping into the swing", () => {
    let body = { x: 250, y: 170, vx: 0, vy: 0, rope: 140, anchorX: 200, anchorY: 40 };
    const start = Math.hypot(body.vx, body.vy);
    for (let i = 0; i < 30; i++) body = stepPendulum(body, 1, 1 / 60);
    expect(Math.hypot(body.vx, body.vy)).toBeGreaterThan(start + 20);
  });

  it("shortens the rope while reeling", () => {
    const next = reelRope(
      { x: 200, y: 200, vx: 0, vy: 0, rope: 160, anchorX: 200, anchorY: 40 },
      230,
      0.2,
    );
    expect(next.rope).toBeLessThan(160);
    expect(next.rope).toBeGreaterThanOrEqual(42);
  });

  it("launches with preserved swing momentum", () => {
    const launched = launchFromSwing({
      x: 260, y: 150, vx: 320, vy: -40, rope: 140, anchorX: 200, anchorY: 40,
    });
    expect(launched.vx).toBeGreaterThan(300);
    expect(launched.vx).toBeGreaterThan(320 * 1.1);
    expect(launched.vy).toBeLessThan(-40);
  });

  it("mounts a ledge when reeling up beside it", () => {
    const mounted = canMountLedge(
      { x: 100, y: 150, w: 40, h: 70 },
      { x: 90, y: 214, w: 180, h: 40 },
      -20,
      true,
    );
    expect(mounted).toBe(true);
  });

  it("does not stretch past the rope length", () => {
    const next = constrainRope({
      x: 200, y: 260, vx: 0, vy: 200, rope: 100, anchorX: 200, anchorY: 40,
    });
    expect(Math.hypot(next.x - 200, next.y - 40)).toBeLessThanOrEqual(100.01);
  });
});
