import { describe, expect, it } from 'vitest'
import { CONTROL_DIVIDER, TRACE_CAPACITY } from '../constants'
import { FunEngine } from '../engine'
import { createSourcesConfig } from '../sources'
import type { FunSlotConfig, FunSlotId, SourcesConfig } from '../types'

const IDLE_SLOTS: FunSlotConfig[] = [
  { id: 'fun1', inputA: 'off', inputB: 'off', equationId: 'a_plus_b' },
  { id: 'fun2', inputA: 'off', inputB: 'off', equationId: 'a_plus_b' },
  { id: 'fun3', inputA: 'off', inputB: 'off', equationId: 'a_plus_b' },
  { id: 'fun4', inputA: 'off', inputB: 'off', equationId: 'a_plus_b' },
]

function makeEngine(
  overrides: Partial<Record<FunSlotId, Partial<FunSlotConfig>>> = {},
  sourceOverrides: Partial<SourcesConfig> = {},
): FunEngine {
  const slots = IDLE_SLOTS.map((slot) => ({ ...slot, ...overrides[slot.id] }))
  return new FunEngine(slots, createSourcesConfig(sourceOverrides))
}

describe('engine timing', () => {
  it('runs one tick per millisecond and carries the remainder', () => {
    const engine = makeEngine()
    expect(engine.advance(10)).toBe(10)
    expect(engine.tickCount).toBe(10)

    const before = engine.tickCount
    expect(engine.advance(0.5)).toBe(0)
    expect(engine.advance(0.5)).toBe(1)
    expect(engine.tickCount).toBe(before + 1)
  })

  it('caps catch-up so a backgrounded tab cannot burst', () => {
    const engine = makeEngine()
    expect(engine.advance(5000)).toBe(100)
    expect(engine.accumulator).toBe(0)
  })

  it('latches control-rate equations every 20 ms only', () => {
    const engine = makeEngine({ fun1: { inputA: 'manualA', inputB: 'off' } })
    engine.advance(CONTROL_DIVIDER)
    expect(engine.outputs.fun1).toBe(0)

    engine.setSourcesConfig(createSourcesConfig({ manualA: 1 }))
    // Ticks 21..39 are not control ticks, so y must not move yet.
    engine.advance(CONTROL_DIVIDER - 1)
    expect(engine.outputs.fun1).toBe(0)

    engine.advance(1)
    expect(engine.outputs.fun1).toBe(1)
  })

  it('advances sawtooth LFOs on every 1 ms tick', () => {
    const engine = makeEngine(
      { fun1: { equationId: 'ramp_f_a_plus_b', inputA: 'manualA', inputB: 'manualB' } },
      { manualA: 0.5, manualB: 0.5 },
    )
    engine.advance(20)
    const trace = Array.from(engine.readTrace('fun1', 'y'))
    expect(trace).toHaveLength(20)
    expect(new Set(trace).size).toBeGreaterThan(15)
  })
})

describe('evaluation order', () => {
  it('lets later slots read earlier outputs from the same control tick', () => {
    const engine = makeEngine(
      {
        fun1: { inputA: 'manualA', inputB: 'manualB' },
        fun2: { inputA: 'fun1', inputB: 'on' },
      },
      { manualA: 0.5, manualB: 0.5 },
    )
    engine.advance(CONTROL_DIVIDER)
    expect(engine.outputs.fun1).toBeCloseTo(1, 6)
    expect(engine.outputs.fun2).toBeCloseTo(1, 6)
  })

  it('delays a forward reference by exactly one control cycle', () => {
    // FUN1 reads FUN2, which the hardware cannot know yet (manual p.16-16).
    const engine = makeEngine({
      fun1: { inputA: 'fun2', inputB: 'off' },
      fun2: { inputA: 'on', inputB: 'off' },
    })

    engine.advance(CONTROL_DIVIDER)
    expect(engine.outputs.fun2).toBeCloseTo(1, 6)
    expect(engine.outputs.fun1).toBe(0)

    engine.advance(CONTROL_DIVIDER)
    expect(engine.outputs.fun1).toBeCloseTo(1, 6)
  })

  it('feeds a FUN chain through four slots', () => {
    const engine = makeEngine(
      {
        fun1: { inputA: 'manualA', inputB: 'off' },
        fun2: { inputA: 'fun1', inputB: 'off' },
        fun3: { inputA: 'fun2', inputB: 'off' },
        fun4: { inputA: 'fun3', inputB: 'off' },
      },
      { manualA: 0.75 },
    )
    engine.advance(CONTROL_DIVIDER)
    expect(engine.outputs.fun4).toBeCloseTo(0.75, 6)
  })
})

describe('state handling', () => {
  it('resets slot state when the equation changes', () => {
    const engine = makeEngine({
      fun1: { equationId: 'ramp_f_a_plus_b', inputA: 'on', inputB: 'off' },
    })
    engine.advance(100)
    expect(engine.funStates.fun1.phase).not.toBe(-1)

    engine.setSlotEquation('fun1', 'a_plus_b')
    expect(engine.funStates.fun1.phase).toBe(-1)
    expect(engine.outputs.fun1).toBe(0)
  })

  it('swaps input polarity context when the source changes', () => {
    const engine = makeEngine()
    expect(engine.funContexts.fun1.bPolarity).toBe('unipolar')
    engine.setSlotInputs('fun1', 'manualA', 'manualB')
    expect(engine.funContexts.fun1.bPolarity).toBe('bipolar')
  })

  it('keeps every output inside the control range for a self-feeding patch', () => {
    const engine = makeEngine(
      {
        fun1: { equationId: 'a_y_plus_b', inputA: 'fun4', inputB: 'manualB' },
        fun2: { equationId: 'y_plus_a_y_plus_b', inputA: 'fun1', inputB: 'manualB' },
        fun3: { equationId: 'a_plus_1_y_plus_b', inputA: 'manualA', inputB: 'fun2' },
        fun4: { equationId: 'a_abs_y_plus_b', inputA: 'fun3', inputB: 'manualB' },
      },
      { manualA: 0.9, manualB: 0.9 },
    )
    for (let i = 0; i < 20; i += 1) engine.advance(100)
    for (const slotId of ['fun1', 'fun2', 'fun3', 'fun4'] as FunSlotId[]) {
      const trace = engine.readTrace(slotId, 'y')
      expect(trace.length).toBe(2000)
      for (const value of trace) {
        expect(Number.isFinite(value)).toBe(true)
        expect(Math.abs(value)).toBeLessThanOrEqual(1)
      }
    }
  })
})
describe('ring buffers', () => {
  it('wraps past capacity and returns the newest window, oldest first', () => {
    const engine = makeEngine({ fun1: { inputA: 'on', inputB: 'off' } })
    for (let i = 0; i < 50; i += 1) engine.advance(100)
    expect(engine.samplesWritten).toBe(5000)
    expect(engine.writeIndex).toBe(5000 % TRACE_CAPACITY)

    const tail = engine.readTrace('fun1', 'y', 10)
    expect(tail).toHaveLength(10)
    expect(tail[tail.length - 1]).toBeCloseTo(engine.outputs.fun1, 6)

    const full = engine.readTrace('fun1', 'y')
    expect(full).toHaveLength(TRACE_CAPACITY)
  })

  it('returns a short window before the buffer is full', () => {
    const engine = makeEngine()
    engine.advance(25)
    expect(engine.readTrace('fun1', 'y', 100)).toHaveLength(25)
    expect(engine.readTrace('fun1', 'y', 100)[24]).toBe(engine.outputs.fun1)
  })

  it('is empty after reset and keeps the configuration', () => {
    const engine = makeEngine({ fun1: { inputA: 'on', inputB: 'off' } })
    engine.advance(200)
    engine.reset()

    expect(engine.tickCount).toBe(0)
    expect(engine.samplesWritten).toBe(0)
    expect(engine.readTrace('fun1', 'y')).toHaveLength(0)
    expect(engine.slots.fun1.inputA).toBe('on')
  })
})

describe('freeze and determinism', () => {
  it('stops ticking while frozen and resumes afterwards', () => {
    const engine = makeEngine()
    engine.advance(100)
    const ticks = engine.tickCount
    const samples = engine.samplesWritten

    engine.setFrozen(true)
    expect(engine.advance(500)).toBe(0)
    expect(engine.tickCount).toBe(ticks)
    expect(engine.samplesWritten).toBe(samples)

    engine.setFrozen(false)
    expect(engine.advance(10)).toBe(10)
  })

  it('produces identical traces for identical configurations', () => {
    const build = () =>
      makeEngine(
        {
          fun1: { equationId: 'ramp_f_a_plus_b', inputA: 'manualA', inputB: 'lfo1' },
          fun2: { equationId: 'a_b_minus_y', inputA: 'fun1', inputB: 'manualB' },
          fun3: { equationId: 'lowpass_f_a_b', inputA: 'manualA', inputB: 'fun2' },
          fun4: { equationId: 'quantize_b_to_a', inputA: 'manualA', inputB: 'fun3' },
        },
        { manualA: 0.3, manualB: 0.6, gate: true },
      )

    const first = build()
    const second = build()
    for (let i = 0; i < 5; i += 1) {
      first.advance(100)
      second.advance(100)
    }

    for (const slotId of ['fun1', 'fun2', 'fun3', 'fun4'] as FunSlotId[]) {
      expect(Array.from(second.readTrace(slotId, 'y'))).toEqual(
        Array.from(first.readTrace(slotId, 'y')),
      )
    }
  })

  it('reports live values through the snapshot', () => {
    const engine = makeEngine(
      { fun1: { inputA: 'manualA', inputB: 'manualB' } },
      { manualA: 0.25, manualB: 0.25 },
    )
    engine.advance(CONTROL_DIVIDER)
    const snapshot = engine.snapshot()

    expect(snapshot.tickCount).toBe(CONTROL_DIVIDER)
    expect(snapshot.frozen).toBe(false)
    expect(snapshot.slots.fun1.a).toBeCloseTo(0.25, 6)
    expect(snapshot.slots.fun1.b).toBeCloseTo(0.25, 6)
    expect(snapshot.slots.fun1.y).toBeCloseTo(0.5, 6)
    expect(snapshot.sources.manualA).toBeCloseTo(0.25, 6)

    // The snapshot must be a copy, not a live view.
    engine.advance(CONTROL_DIVIDER)
    expect(snapshot.tickCount).toBe(CONTROL_DIVIDER)
  })
})

