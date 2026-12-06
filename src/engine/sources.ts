// src/engine/sources.ts
/**
 * Virtual signal sources: LFO 1/2, GPhas1, one ADSR envelope and the manual controllers.
 *
 * Pure math only - no React, DOM or Web Audio. Every returned value is clamped to the
 * control range, and the sample & hold LFO uses a deterministic PRNG so a given config
 * always produces the same trace (required by the engine's determinism tests).
 *
 * Hardware note: the K2500 has separate ENV2/ENV3/AMPENV generators. The visualizer runs
 * a single envelope and mirrors it onto all three envelope sources, clamped per source
 * polarity (ENV2/ENV3 bipolar, AMPENV unipolar).
 */
import type {
  ControllerConfig,
  EnvelopeConfig,
  EnvelopeState,
  LfoConfig,
  LfoState,
  LfoWaveform,
  SourceState,
  SourceValues,
  SourcesConfig,
} from './types'
import { clampBipolar, clampUnit } from './math'

export const LFO_MIN_HZ = 0.05
export const LFO_MAX_HZ = 20
export const TEMPO_MIN_BPM = 20
export const TEMPO_MAX_BPM = 300

const LFO1_SEED = 0x9e3779b9
const LFO2_SEED = 0x2545f491

export function createLfoConfig(overrides: Partial<LfoConfig> = {}): LfoConfig {
  return { waveform: 'sine', rateHz: 1, bipolar: true, phaseOffset: 0, ...overrides }
}

export function createEnvelopeConfig(overrides: Partial<EnvelopeConfig> = {}): EnvelopeConfig {
  const base: EnvelopeConfig = {
    attackSec: 0.01,
    decaySec: 0.2,
    sustainLevel: 0.6,
    releaseSec: 0.3,
    bipolar: false,
  }
  return { ...base, ...overrides }
}

/** Partial overrides, with the controller block also allowed to be partial. */
export interface SourcesConfigOverrides extends Omit<Partial<SourcesConfig>, 'controllers'> {
  controllers?: Partial<ControllerConfig>
}

export function createSourcesConfig(overrides: SourcesConfigOverrides = {}): SourcesConfig {
  const base: SourcesConfig = {
    manualA: 0,
    manualB: 0,
    velocity: 1,
    controllers: { pwheel: 0, mwheel: 0, mpress: 0, data: 0, foot: 0 },
    lfo1: createLfoConfig(),
    lfo2: createLfoConfig({ waveform: 'triangle', rateHz: 0.25 }),
    env: createEnvelopeConfig(),
    gate: false,
    tempoBpm: 120,
  }
  return { ...base, ...overrides, controllers: { ...base.controllers, ...overrides.controllers } }
}

export function createLfoState(seed: number): LfoState {
  return { phase: 0, held: 0, rng: seed >>> 0 }
}

export function createEnvelopeState(): EnvelopeState {
  return { stage: 'idle', level: 0 }
}

export function createSourceState(): SourceState {
  return {
    timeSec: 0,
    lfo1: createLfoState(LFO1_SEED),
    lfo2: createLfoState(LFO2_SEED),
    env: createEnvelopeState(),
    gphasPhase: 0,
  }
}

/** xorshift32 - deterministic, cheap, and good enough for a sample & hold source. */
function nextRandom(state: LfoState): number {
  let x = state.rng || LFO1_SEED
  x ^= x << 13
  x >>>= 0
  x ^= x >>> 17
  x ^= x << 5
  x >>>= 0
  state.rng = x
  return (x / 0xffffffff) * 2 - 1
}

/** Shaping stage of an LFO. `u` is the normalised phase, `held` the S&H latch. */
function shapeLfo(waveform: LfoWaveform, u: number, held: number): number {
  switch (waveform) {
    case 'sine':
      return Math.sin(2 * Math.PI * u)
    case 'triangle':
      return u < 0.5 ? 4 * u - 1 : 3 - 4 * u
    case 'square':
      return u < 0.5 ? 1 : -1
    case 'sawUp':
      return 2 * u - 1
    case 'sawDown':
      return 1 - 2 * u
    case 'sampleHold':
      return held
  }
}

/**
 * Advance one LFO by `dt` seconds and return its (clamped) current value.
 * Rates are clamped to the hardware-friendly 0.05..20 Hz range.
 */
export function tickLfo(config: LfoConfig, state: LfoState, dt: number): number {
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0
  const rate = Math.min(
    LFO_MAX_HZ,
    Math.max(LFO_MIN_HZ, Number.isFinite(config.rateHz) ? config.rateHz : LFO_MIN_HZ),
  )
  const advanced = state.phase + rate * step
  const cycles = Math.floor(advanced)
  state.phase = advanced - cycles
  if (cycles > 0) state.held = nextRandom(state)
  const u = ((state.phase + config.phaseOffset) % 1 + 1) % 1
  const raw = shapeLfo(config.waveform, u, state.held)
  return config.bipolar ? clampBipolar(raw) : clampUnit((raw + 1) / 2)
}
/**
 * Advance the ADSR by `dt` seconds and return its clamped output.
 * `gate` true holds attack/decay/sustain; false releases from the current level.
 * `velocity` (0..+1) caps the attack peak, and the sustain level scales with it, so a
 * soft "keystroke" never reaches full scale.
 */
export function tickEnvelope(
  config: EnvelopeConfig,
  state: EnvelopeState,
  dt: number,
  gate: boolean,
  velocity = 1,
): number {
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0
  const peak = clampUnit(velocity)
  const sustainLevel = clampUnit(config.sustainLevel) * peak

  if (!gate) {
    if (state.stage !== 'idle' && state.stage !== 'release') state.stage = 'release'
  } else if (state.stage === 'idle' || state.stage === 'release') {
    state.stage = 'attack'
  }

  const attack = Math.max(0, config.attackSec)
  const decay = Math.max(0, config.decaySec)
  const release = Math.max(0, config.releaseSec)

  // Instant stages (0 s attack/decay/release) must cascade inside a single tick, so loop
  // until the stage stops changing.
  for (let guard = 0; guard < 4; guard += 1) {
    const stageBefore = state.stage
    switch (state.stage) {
      case 'attack':
        state.level = attack <= 0 ? peak : Math.min(peak, state.level + step / attack)
        if (state.level >= peak) state.stage = 'decay'
        break
      case 'decay':
        state.level =
          decay <= 0
            ? sustainLevel
            : Math.max(sustainLevel, state.level - (step * (peak - sustainLevel)) / decay)
        if (state.level <= sustainLevel) state.stage = 'sustain'
        break
      case 'sustain':
        state.level = sustainLevel
        break
      case 'release':
        state.level = Math.max(0, state.level - (release <= 0 ? 1 : step / release))
        if (state.level <= 0) state.stage = 'idle'
        break
      case 'idle':
        state.level = 0
        break
    }
    if (state.stage === stageBefore) break
  }

  state.level = clampUnit(state.level)
  return config.bipolar ? clampBipolar(2 * state.level - 1) : state.level
}

/**
 * Advance every source by one tick and produce the value map the FUN engine reads.
 * GPhas1 is a rising sawtooth locked to the tempo (one cycle per beat).
 */
export function tickSources(config: SourcesConfig, state: SourceState, dt: number): SourceValues {
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0
  const lfo1 = tickLfo(config.lfo1, state.lfo1, step)
  const lfo2 = tickLfo(config.lfo2, state.lfo2, step)
  const velocity = clampUnit(config.velocity)
  const env = tickEnvelope(config.env, state.env, step, config.gate, velocity)

  state.timeSec += step
  const tempo = Math.min(TEMPO_MAX_BPM, Math.max(TEMPO_MIN_BPM, config.tempoBpm))
  state.gphasPhase = (state.gphasPhase + (tempo / 60) * step) % 1

  const controllers = config.controllers

  return {
    off: 0,
    on: 1,
    velocity,
    manualA: clampBipolar(config.manualA),
    manualB: clampBipolar(config.manualB),
    pwheel: clampBipolar(controllers.pwheel),
    mwheel: clampUnit(controllers.mwheel),
    mpress: clampUnit(controllers.mpress),
    data: clampUnit(controllers.data),
    foot: clampUnit(controllers.foot),
    lfo1: clampBipolar(lfo1),
    lfo2: clampBipolar(lfo2),
    gphas1: clampBipolar(2 * state.gphasPhase - 1),
    env2: clampBipolar(env),
    env3: clampBipolar(env),
    ampenv: clampUnit(env),
  }
}

