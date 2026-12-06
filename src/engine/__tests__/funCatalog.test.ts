import { describe, expect, it } from 'vitest'
import { CONTROL_DT, TICK_DT } from '../constants'
import {
  FUN_EQUATION_MAP,
  FUN_EQUATIONS,
  getEquationsForModel,
  groupEquationsByCategory,
} from '../funCatalog'
import { FUN_IMPLEMENTATIONS } from '../funEquations'
import { createFunState, wrapBipolar } from '../math'
import type { FunDefinition, FunEvalContext, FunState } from '../types'

const BIPOLAR: FunEvalContext = { aPolarity: 'bipolar', bPolarity: 'bipolar' }
const UNIPOLAR_B: FunEvalContext = { aPolarity: 'bipolar', bPolarity: 'unipolar' }

function equation(id: string): FunDefinition {
  const found = FUN_EQUATION_MAP.get(id)
  if (!found) throw new Error(`Equation "${id}" is not registered`)
  return found
}

function run(
  id: string,
  a: number,
  b: number,
  state: FunState = createFunState(),
  ctx: FunEvalContext = BIPOLAR,
): number {
  const def = equation(id)
  const dt = def.evaluationRate === 'tick' ? TICK_DT : CONTROL_DT
  return def.evaluate(a, b, state, dt, ctx)
}

const SWEEP = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1]

describe('FUN catalog', () => {
  it('registers exactly the 49 equations documented for the K2500', () => {
    expect(FUN_EQUATIONS).toHaveLength(49)
    expect(Object.keys(FUN_IMPLEMENTATIONS)).toHaveLength(49)
    const ids = FUN_EQUATIONS.map((definition) => definition.id)
    expect(new Set(ids).size).toBe(49)
  })

  it('keeps metadata and implementations in lockstep', () => {
    for (const definition of FUN_EQUATIONS) {
      expect(typeof definition.evaluate, definition.id).toBe('function')
      expect(definition.models.length, definition.id).toBeGreaterThan(0)
    }
  })

  it('cites a manual page for every verified equation', () => {
    for (const definition of FUN_EQUATIONS) {
      if (!definition.verified) continue
      expect(definition.source, definition.id).toContain('K25 Performance Guide ch.16')
    }
  })

  it('groups every equation into a category without losing any', () => {
    const groups = groupEquationsByCategory()
    const total = groups.reduce((sum, group) => sum + group.equations.length, 0)
    expect(total).toBe(FUN_EQUATIONS.length)
  })

  it('only exposes the K2500 set until other models are transcribed', () => {
    expect(getEquationsForModel('k2500')).toHaveLength(49)
    expect(getEquationsForModel('k2000')).toHaveLength(49)
    expect(getEquationsForModel('pc3')).toHaveLength(0)
  })

  it('stays finite and clamped to [-1, +1] for every equation', () => {
    for (const definition of FUN_EQUATIONS) {
      for (const a of SWEEP) {
        for (const b of SWEEP) {
          const out = definition.evaluate(a, b, createFunState(), CONTROL_DT, BIPOLAR)
          expect(Number.isFinite(out), `${definition.id}(${a}, ${b}) = ${out}`).toBe(true)
          expect(Math.abs(out), `${definition.id}(${a}, ${b}) = ${out}`).toBeLessThanOrEqual(1)
        }
      }
    }
  })
})
describe('equations transcribed from chapter 16', () => {
  it('a(b-y) walks .5, .25, .375 as in the manual example', () => {
    const state = createFunState()
    const first = run('a_b_minus_y', 0.5, 1, state)
    state.y = first
    const second = run('a_b_minus_y', 0.5, 1, state)
    state.y = second
    const third = run('a_b_minus_y', 0.5, 1, state)

    expect(first).toBeCloseTo(0.5, 6)
    expect(second).toBeCloseTo(0.25, 6)
    expect(third).toBeCloseTo(0.375, 6)
  })

  it('a * 10^b uses a x 10^(2b) / 100', () => {
    expect(run('a_times_10_pow_b', 1, 1)).toBeCloseTo(1, 6)
    expect(run('a_times_10_pow_b', 1, 0)).toBeCloseTo(0.01, 6)
    expect(run('a_times_10_pow_b', 1, -1)).toBeCloseTo(0.0001, 6)
    expect(run('a_times_10_pow_b', -1, -1)).toBeCloseTo(-0.0001, 6)
  })

  it('logic equations treat TRUE as "greater than +.5"', () => {
    expect(run('a_and_b', 0.5, 1)).toBe(0)
    expect(run('a_and_b', 0.51, 1)).toBe(1)
    expect(run('a_or_b', 0.5, 0.5)).toBe(0)
    expect(run('a_or_b', 0.6, -1)).toBe(1)
  })

  it('Quantize b to a follows the p.16-6 step table', () => {
    // a = 0 means "1 step, no effect": straight pass-through.
    expect(run('quantize_b_to_a', 0, 0.4, createFunState(), UNIPOLAR_B)).toBeCloseTo(0.4, 6)
    // a = 1 with unipolar b: 16 steps -> nearest 1/16.
    expect(run('quantize_b_to_a', 1, 0.4, createFunState(), UNIPOLAR_B)).toBeCloseTo(0.375, 6)
    // a = .5 with unipolar b: 8 steps.
    expect(run('quantize_b_to_a', 0.5, 0.7, createFunState(), UNIPOLAR_B)).toBeCloseTo(0.75, 6)
    // a = 1 with bipolar b: 8 steps across -1..+1.
    expect(run('quantize_b_to_a', 1, 0.4)).toBeCloseTo(0.5, 6)
  })

  it('warp4 inverts b only when it jumps further than input a', () => {
    const state = createFunState()
    state.prevB = 0
    expect(run('warp4', 0.5, 0.2, state)).toBeCloseTo(0.2, 6)
    expect(run('warp4', 0.1, 0.2, state)).toBeCloseTo(-0.2, 6)
  })

  it('warp8 wraps a*b*8 instead of clipping (consistent rows of the p.16-12 table)', () => {
    expect(run('warp8', -0.525, 1)).toBeCloseTo(-0.2, 6)
    expect(run('warp8', 0.325, 1)).toBeCloseTo(0.6, 6)
    expect(run('warp8', 0.05, 1)).toBeCloseTo(0.4, 6)
  })

  it('b / (1 - a) saturates at a = +1', () => {
    expect(run('b_div_1_minus_a', 1, 1)).toBe(1)
    expect(run('b_div_1_minus_a', 1, -1)).toBe(-1)
    expect(run('b_div_1_minus_a', 1, 0)).toBe(0)
    expect(run('b_div_1_minus_a', 0, 0.5)).toBeCloseTo(0.5, 6)
  })

  it('diode equations shift by .5 and .25 of the range', () => {
    expect(run('diode_a_minus_b', 0, 0.5)).toBe(0)
    expect(run('diode_a_minus_b_plus_05', 0, 0)).toBeCloseTo(0.5, 6)
    expect(run('diode_a_minus_b_minus_05', 0, 0)).toBe(0)
    expect(run('diode_a_minus_b_plus_025', -1, -1)).toBeCloseTo(0.25, 6)
    expect(run('diode_a_minus_b_minus_025', 0.5, 0)).toBeCloseTo(0.25, 6)
  })

  it('sawtooth LFOs advance 2 x frequency x dt per tick', () => {
    const state = createFunState()
    expect(state.phase).toBe(-1)
    // 25 x (a + b) = 25 Hz at a = b = .5; one 1 ms tick moves the phase by 0.05.
    expect(run('ramp_f_a_plus_b', 0.5, 0.5, state)).toBeCloseTo(-0.95, 6)
    // Negative frequencies fall: from -1 the phase drops past the bottom and wraps to +0.95.
    const falling = createFunState()
    expect(run('ramp_f_a_minus_b', 0, 1, falling)).toBeCloseTo(0.95, 6)
  })
})

describe('math helpers', () => {
  it('wraps values by +/-2 and leaves in-range values alone', () => {
    expect(wrapBipolar(0.4)).toBeCloseTo(0.4, 6)
    expect(wrapBipolar(-4.2)).toBeCloseTo(-0.2, 6)
    expect(wrapBipolar(1.2)).toBeCloseTo(-0.8, 6)
  })
})

