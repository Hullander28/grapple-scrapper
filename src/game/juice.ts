export interface BurstBit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
}

export interface DebrisBit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  life: number;
  w: number;
  h: number;
  color: string;
}

export function decayShake(shake: number, dt: number): number {
  return Math.max(0, shake - dt * 28);
}

export function hitFlashStrength(flash: number): number {
  if (flash <= 0) return 0;
  return Math.min(1, flash / 0.08);
}

export function sparkBurst(x: number, y: number, color: string, count: number, speed = 180): BurstBit[] {
  const bits: BurstBit[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const pace = speed * (0.45 + Math.random() * 0.7);
    bits.push({
      x,
      y,
      vx: Math.cos(angle) * pace,
      vy: Math.sin(angle) * pace - 30,
      life: 0.18 + Math.random() * 0.22,
      max: 0.4,
      color,
      size: 2 + Math.random() * 3,
    });
  }
  return bits;
}

export function scrapDebris(x: number, y: number, count: number): DebrisBit[] {
  const colors = ["#c5ced8", "#8d99a8", "#ffbf2e", "#f0a202"];
  const bits: DebrisBit[] = [];
  for (let i = 0; i < count; i++) {
    bits.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 280,
      vy: -80 - Math.random() * 220,
      rot: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 14,
      life: 0.35 + Math.random() * 0.35,
      w: 6 + Math.random() * 10,
      h: 4 + Math.random() * 6,
      color: colors[i % colors.length],
    });
  }
  return bits;
}

export function stepDebris(bits: DebrisBit[], dt: number): DebrisBit[] {
  for (const bit of bits) {
    bit.life -= dt;
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.vy += 520 * dt;
    bit.rot += bit.spin * dt;
  }
  return bits.filter((bit) => bit.life > 0);
}
