// src/engine/math.ts
// Pure numeric helpers for the V.A.S.T. FUN engine. No DOM, React or Web Audio.
import type { FunState } from './types'

export const FUN_MIN = -1
export const FUN_MAX = 1

/**
 * Clamp to the bipolar control range [-1, +1].
 * Non-finite input is treated as "no signal": +Inf -> +1, -Inf -> -1, NaN -> 0.
 */
export function clampBipolar(value: number): number {
  if (Number.isNaN(value)) return 0
  if (value === Infinity) return FUN_MAX
  if (value === -Infinity) return FUN_MIN
  if (value > FUN_MAX) return FUN_MAX
  if (value < FUN_MIN) return FUN_MIN
  return value
}

/** Clamp to the unipolar control range [0, +1]. */
export function clampUnit(value: number): number {
  if (Number.isNaN(value)) return 0
  if (value === Infinity) return 1
  if (value === -Infinity) return 0
  if (value > 1) return 1
  if (value < 0) return 0
  return value
}

/**
 * Fold a value into [-1, +1] by repeatedly adding/subtracting 2.
 * Used by `warp8(a, b)` (a * b * 8), which wraps instead of clipping.
 */
export function wrapBipolar(value: number): number {
  if (!Number.isFinite(value)) return 0
  if (value >= FUN_MIN && value <= FUN_MAX) return value
  return ((((value + 1) % 2) + 2) % 2) - 1
}

/**
 * Hardware logic threshold. Chapter 16 defines TRUE as "greater than +.5" for
 * `a AND b`, `a OR b`, `Sample b On a`, `Track b While a` and friends.
 */
export const LOGIC_THRESHOLD = 0.5

export function isTrue(value: number): boolean {
  return value > LOGIC_THRESHOLD
}

/** Value of the hardware OFF constant. */
export const OFF = 0
/** Value of the hardware ON constant. */
export const ON = 1

/** One-pole smoothing coefficient for a cutoff in Hz over a period of `dt` seconds. */
export function onePoleAlpha(hz: number, dt: number): number {
  const safeHz = Math.max(0, Number.isFinite(hz) ? hz : 0)
  const safeDt = Math.max(0, Number.isFinite(dt) ? dt : 0)
  const alpha = 1 - Math.exp(-2 * Math.PI * safeHz * safeDt)
  return clampUnit(alpha)
}

/**
 * Map a bipolar value onto the hardware's signed 16-bit representation,
 * as used by `warp3(a, b)` (the XOR/Variable Inverter equation).
 */
export function toInt16(value: number): number {
  return Math.round(clampBipolar(value) * 32767)
}

/** Inverse of {@link toInt16}: a signed 16-bit word back into [-1, +1]. */
export function fromInt16(word: number): number {
  return clampBipolar((word | 0) / 32768)
}

/** Fresh per-slot state. `y` starts at 0, matching the hardware on note-on. */
export function createFunState(): FunState {
  return {
    y: 0,
    prevA: 0,
    prevB: 0,
    held: 0,
    filter: 0,
    phase: -1,
  }
}

/** Format a control value the way the UI readouts show it: "-0.000" .. "+1.000". */
export function formatBipolar(value: number): string {
  const clamped = clampBipolar(value)
  const sign = clamped < 0 ? '-' : '+'
  return `${sign}${Math.abs(clamped).toFixed(3)}`
}
