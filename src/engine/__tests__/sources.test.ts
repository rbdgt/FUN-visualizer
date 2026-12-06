import { describe, expect, it } from 'vitest'
import { TICK_DT } from '../constants'
import {
  LFO_MAX_HZ,
  createEnvelopeConfig,
  createLfoConfig,
  createLfoState,
  createSourceState,
  createSourcesConfig,
  tickEnvelope,
  tickLfo,
  tickSources,
} from '../sources'
import { SIGNAL_SOURCES } from '../synthModels'
import type { LfoConfig, LfoState } from '../types'

function runLfo(config: LfoConfig, state: LfoState, seconds: number): number {
  const steps = Math.round(seconds / TICK_DT)
  let value = 0
  for (let i = 0; i < steps; i += 1) value = tickLfo(config, state, TICK_DT)
  return value
}

function sequence(config: LfoConfig, state: LfoState, steps: number): number[] {
  const out: number[] = []
  for (let i = 0; i < steps; i += 1) out.push(tickLfo(config, state, TICK_DT))
  return out
}

describe('virtual LFOs', () => {
  it('follows sin(2*pi*f*t) at 1 Hz', () => {
    expect(runLfo(createLfoConfig({ waveform: 'sine' }), createLfoState(1), 0.25)).toBeCloseTo(1, 3)
    expect(runLfo(createLfoConfig({ waveform: 'sine' }), createLfoState(1), 0.75)).toBeCloseTo(-1, 3)
  })

  it('shapes square, saws and triangle from the same phase', () => {
    const at = (waveform: LfoConfig['waveform'], seconds: number) =>
      runLfo(createLfoConfig({ waveform, rateHz: 1 }), createLfoState(1), seconds)

    expect(at('square', 0.1)).toBe(1)
    expect(at('square', 0.6)).toBe(-1)
    expect(at('sawUp', 0.25)).toBeCloseTo(-0.5, 3)
    expect(at('sawUp', 0.75)).toBeCloseTo(0.5, 3)
    expect(at('sawDown', 0.25)).toBeCloseTo(0.5, 3)
    expect(at('triangle', 0.25)).toBeCloseTo(0, 3)
    expect(at('triangle', 0.5)).toBeCloseTo(1, 3)
    expect(at('triangle', 0.75)).toBeCloseTo(0, 3)
  })

  it('applies the phase offset before shaping', () => {
    const config = createLfoConfig({ waveform: 'sine', phaseOffset: 0.25 })
    expect(tickLfo(config, createLfoState(1), 0)).toBeCloseTo(1, 6)
  })

  it('maps into 0..+1 when set to unipolar', () => {
    const upper = createLfoConfig({ waveform: 'sine', bipolar: false })
    expect(runLfo(upper, createLfoState(1), 0.25)).toBeCloseTo(1, 3)
    const lower = createLfoConfig({ waveform: 'sine', bipolar: false })
    expect(runLfo(lower, createLfoState(1), 0.75)).toBeCloseTo(0, 3)
  })

  it('clamps the rate to the 20 Hz ceiling', () => {
    const fast = createLfoConfig({ waveform: 'sawUp', rateHz: 500 })
    const reference = createLfoConfig({ waveform: 'sawUp', rateHz: LFO_MAX_HZ })
    expect(sequence(fast, createLfoState(7), 64)).toEqual(sequence(reference, createLfoState(7), 64))
  })

  it('sample & hold is deterministic and holds between cycles', () => {
    const config = createLfoConfig({ waveform: 'sampleHold', rateHz: 4 })
    const first = sequence(config, createLfoState(11), 500)
    const second = sequence(config, createLfoState(11), 500)
    expect(second).toEqual(first)

    const changes = first.filter((value, index) => index > 0 && value !== first[index - 1]).length
    // 4 Hz over 0.5 s is two cycles, so only a couple of new values.
    expect(changes).toBeGreaterThan(0)
    expect(changes).toBeLessThan(5)
  })
})
describe('ADSR envelope', () => {
  const config = createEnvelopeConfig({
    attackSec: 0.01,
    decaySec: 0.01,
    sustainLevel: 0.5,
    releaseSec: 0.01,
  })

  it('attacks, decays to sustain, then releases to zero', () => {
    const state = createSourceState().env
    for (let i = 0; i < 5; i += 1) tickEnvelope(config, state, TICK_DT, true)
    expect(state.stage).toBe('attack')

    for (let i = 0; i < 25; i += 1) tickEnvelope(config, state, TICK_DT, true)
    expect(state.stage).toBe('sustain')
    expect(state.level).toBeCloseTo(0.5, 3)

    for (let i = 0; i < 20; i += 1) tickEnvelope(config, state, TICK_DT, false)
    expect(state.level).toBe(0)
    expect(state.stage).toBe('idle')
  })

  it('maps to -1..+1 when bipolar', () => {
    const bipolar = createEnvelopeConfig({ ...config, bipolar: true })
    const state = createSourceState().env
    expect(tickEnvelope(bipolar, state, TICK_DT, false)).toBeCloseTo(-1, 6)
  })

  it('scales the peak and the sustain level with velocity', () => {
    const soft = createSourceState().env
    for (let i = 0; i < 40; i += 1) tickEnvelope(config, soft, TICK_DT, true, 0.5)
    expect(soft.stage).toBe('sustain')
    // sustain .5 x velocity .5
    expect(soft.level).toBeCloseTo(0.25, 3)

    const hard = createSourceState().env
    for (let i = 0; i < 40; i += 1) tickEnvelope(config, hard, TICK_DT, true, 1)
    expect(hard.level).toBeCloseTo(0.5, 3)
  })

  it('stays silent at zero velocity', () => {
    const state = createSourceState().env
    for (let i = 0; i < 30; i += 1) tickEnvelope(config, state, TICK_DT, true, 0)
    expect(state.level).toBe(0)
  })

  it('releases from a velocity-scaled peak', () => {
    const state = createSourceState().env
    for (let i = 0; i < 40; i += 1) tickEnvelope(config, state, TICK_DT, true, 1)
    for (let i = 0; i < 20; i += 1) tickEnvelope(config, state, TICK_DT, false, 1)
    expect(state.level).toBe(0)
    expect(state.stage).toBe('idle')
  })

  it('handles zero-length stages without stalling', () => {
    const instant = createEnvelopeConfig({
      attackSec: 0,
      decaySec: 0,
      sustainLevel: 0.8,
      releaseSec: 0,
    })
    const state = createSourceState().env
    tickEnvelope(instant, state, TICK_DT, true)
    expect(state.level).toBeCloseTo(0.8, 6)
    tickEnvelope(instant, state, TICK_DT, false)
    expect(state.level).toBe(0)
  })
})

describe('source rack', () => {
  it('publishes every non-FUN source, clamped', () => {
    const config = createSourcesConfig({
      manualA: 5,
      manualB: -5,
      velocity: 4,
      controllers: { pwheel: -3, mwheel: 2, mpress: 0.5, data: -1, foot: 0.25 },
      gate: true,
    })
    const values = tickSources(config, createSourceState(), TICK_DT)

    const expectedKeys = SIGNAL_SOURCES.filter((source) => !source.id.startsWith('fun'))
      .map((source) => source.id)
      .sort()
    expect(Object.keys(values).sort()).toEqual(expectedKeys)

    for (const [id, value] of Object.entries(values)) {
      expect(Number.isFinite(value), id).toBe(true)
      expect(Math.abs(value), id).toBeLessThanOrEqual(1)
    }
    expect(values.manualA).toBe(1)
    expect(values.manualB).toBe(-1)
    expect(values.pwheel).toBe(-1)
    expect(values.mwheel).toBe(1)
    expect(values.data).toBe(0)
    expect(values.off).toBe(0)
    expect(values.on).toBe(1)
    expect(values.velocity).toBe(1)
  })

  it('derives GPhas1 from the tempo (one cycle per beat)', () => {
    const config = createSourcesConfig({ tempoBpm: 60 })
    const state = createSourceState()
    const steps = Math.round(0.25 / TICK_DT)
    let values = tickSources(config, state, TICK_DT)
    for (let i = 1; i < steps; i += 1) values = tickSources(config, state, TICK_DT)
    expect(values.gphas1).toBeCloseTo(-0.5, 2)
  })

  it('is deterministic for a fixed config', () => {
    const config = createSourcesConfig({ gate: true })
    const a = createSourceState()
    const b = createSourceState()
    for (let i = 0; i < 200; i += 1) {
      expect(tickSources(config, b, TICK_DT)).toEqual(tickSources(config, a, TICK_DT))
    }
  })
})

