import { describe, expect, it } from 'vitest'
import {
  WHEEL_POSITION_STEP,
  WHEEL_POSITION_STEP_FAST,
  clampToRange,
  decimalsForStep,
  positionToValue,
  snapToStep,
  valueToPosition,
  wheelPosition,
} from '../controlScale'

describe('control scale', () => {
  it('maps linear values to positions and back', () => {
    expect(valueToPosition(-1, -1, 1)).toBeCloseTo(0, 6)
    expect(valueToPosition(0, -1, 1)).toBeCloseTo(50, 6)
    expect(valueToPosition(1, -1, 1)).toBeCloseTo(100, 6)
    expect(positionToValue(25, -1, 1)).toBeCloseTo(-0.5, 6)
    expect(positionToValue(valueToPosition(0.3, -1, 1), -1, 1)).toBeCloseTo(0.3, 6)
  })

  it('maps log ranges geometrically', () => {
    // 0.05 Hz .. 20 Hz: the midpoint is the geometric mean, 1 Hz.
    expect(positionToValue(50, 0.05, 20, 'log')).toBeCloseTo(1, 4)
    expect(valueToPosition(1, 0.05, 20, 'log')).toBeCloseTo(50, 4)
    expect(valueToPosition(0.05, 0.05, 20, 'log')).toBeCloseTo(0, 6)
    expect(valueToPosition(20, 0.05, 20, 'log')).toBeCloseTo(100, 6)
    expect(positionToValue(valueToPosition(7.5, 0.05, 20, 'log'), 0.05, 20, 'log')).toBeCloseTo(
      7.5,
      4,
    )
  })

  it('clamps out-of-range values on both axes', () => {
    expect(valueToPosition(99, -1, 1)).toBeCloseTo(100, 6)
    expect(positionToValue(-20, 0, 1)).toBeCloseTo(0, 6)
    expect(positionToValue(500, 0, 1)).toBeCloseTo(1, 6)
    expect(clampToRange(Number.NaN, 2, 5)).toBe(2)
  })

  it('derives decimals from the step', () => {
    expect(decimalsForStep(0.001)).toBe(3)
    expect(decimalsForStep(0.01)).toBe(2)
    expect(decimalsForStep(0.5)).toBe(1)
    expect(decimalsForStep(1)).toBe(0)
    expect(decimalsForStep(0)).toBe(3)
  })

  it('snaps onto the step grid without float noise', () => {
    expect(snapToStep(0.7400000001, 0.001)).toBe(0.74)
    expect(snapToStep(0.7449, 0.01)).toBe(0.74)
    expect(snapToStep(119.6, 1)).toBe(120)
    // Snapped to 1.235 first, then display-rounded to the requested 2 decimals.
    expect(snapToStep(1.23456, 0.001, 2)).toBe(1.24)
    expect(snapToStep(1.23456, 0.001)).toBe(1.235)
  })

  it('nudges a slider one notch per wheel event', () => {
    // Wheel up is deltaY < 0, which moves the value up the track.
    expect(wheelPosition(50, -1)).toBeCloseTo(50 + WHEEL_POSITION_STEP, 6)
    expect(wheelPosition(50, 1)).toBeCloseTo(50 - WHEEL_POSITION_STEP, 6)
    // Shift takes a bigger bite.
    expect(wheelPosition(50, -1, true)).toBeCloseTo(50 + WHEEL_POSITION_STEP_FAST, 6)
    expect(wheelPosition(50, 1, true)).toBeCloseTo(50 - WHEEL_POSITION_STEP_FAST, 6)
  })

  it('refuses to move past an end, so the page can still scroll there', () => {
    expect(wheelPosition(100, -1)).toBeNull()
    expect(wheelPosition(0, 1)).toBeNull()
    // Still moves (clamped) when there is room left, so the gesture is consumed.
    expect(wheelPosition(99, -1, true)).toBeCloseTo(100, 6)
  })

  it('ignores an empty gesture', () => {
    expect(wheelPosition(50, 0)).toBeNull()
    expect(wheelPosition(50, Number.NaN)).toBeNull()
  })
})
