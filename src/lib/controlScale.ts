// src/lib/controlScale.ts
/**
 * Presentation math for the slider rows: linear/log mapping between a control value and
 * its 0..100 slider position, plus rounding helpers. Pure functions, no React.
 */

export type ScaleKind = 'linear' | 'log'

const EPSILON = 1e-6

export function clampToRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  if (value < min) return min
  if (value > max) return max
  return value
}

function logBounds(min: number, max: number): [number, number] {
  const lo = Math.log(Math.max(min, EPSILON))
  const hi = Math.log(Math.max(max, min * (1 + EPSILON)))
  return [lo, hi]
}

/** Control value -> slider position (0..100). */
export function valueToPosition(
  value: number,
  min: number,
  max: number,
  scale: ScaleKind = 'linear',
): number {
  if (scale === 'log') {
    const [lo, hi] = logBounds(min, max)
    if (hi === lo) return 0
    const clamped = Math.log(Math.max(clampToRange(value, min, max), EPSILON))
    return ((clamped - lo) / (hi - lo)) * 100
  }
  if (max === min) return 0
  return ((clampToRange(value, min, max) - min) / (max - min)) * 100
}

/** Slider position (0..100) -> control value. */
export function positionToValue(
  position: number,
  min: number,
  max: number,
  scale: ScaleKind = 'linear',
): number {
  const ratio = clampToRange(position, 0, 100) / 100
  if (scale === 'log') {
    const [lo, hi] = logBounds(min, max)
    return clampToRange(Math.exp(lo + (hi - lo) * ratio), min, max)
  }
  return clampToRange(min + (max - min) * ratio, min, max)
}

/** Number of decimals implied by a step, e.g. 0.001 -> 3, 1 -> 0. */
export function decimalsForStep(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 3
  const text = String(step)
  const dot = text.indexOf('.')
  if (dot === -1) return 0
  return Math.min(6, text.length - dot - 1)
}

/** Round a value onto the step grid and strip float noise. */
export function snapToStep(value: number, step: number, decimals?: number): number {
  if (!Number.isFinite(value)) return value
  if (!Number.isFinite(step) || step <= 0) return value
  const snapped = Math.round(value / step) * step
  const places = Math.min(6, Math.max(0, decimals ?? decimalsForStep(step)))
  return Number(snapped.toFixed(places))
}
