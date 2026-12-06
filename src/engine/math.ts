// src/engine/math.ts
export function clampBipolar(value: number): number {
  if (!Number.isFinite(value)) return value > 0 ? 1 : value < 0 ? -1 : 0;
  if (value > 1) return 1;
  if (value < -1) return -1;
  return value;
}

export function createInitialFunState(): FunState {
  return {
    prevY: 0,
    prevA: 0,
    prevB: 0,
    heldValue: 0,
    filterState: 0,
    rampPhase: 0,
  };
}