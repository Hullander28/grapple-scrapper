export const COMBO_WINDOW = 2.4;
export const MAX_COMBO = 5;

export interface ComboState {
  count: number;
  timer: number;
  max: number;
}

export function createCombo(): ComboState {
  return { count: 0, timer: 0, max: 0 };
}

export function comboMultiplier(count: number): number {
  if (count <= 1) return 1;
  return Math.min(MAX_COMBO, count);
}

export function bumpCombo(state: ComboState): ComboState {
  const count = Math.min(MAX_COMBO, state.count + 1);
  return { count, timer: COMBO_WINDOW, max: Math.max(state.max, count) };
}

export function tickCombo(state: ComboState, dt: number): ComboState {
  if (state.count <= 0) return state;
  const timer = state.timer - dt;
  if (timer <= 0) return { count: 0, timer: 0, max: state.max };
  return { ...state, timer };
}

export function breakCombo(state: ComboState): ComboState {
  return { count: 0, timer: 0, max: state.max };
}

export function comboReward(base: number, count: number): number {
  return Math.max(0, Math.round(base * comboMultiplier(count)));
}

export function comboCallout(count: number): string | null {
  if (count < 2) return null;
  return count >= MAX_COMBO ? "x5 MAX!" : `x${count}`;
}
