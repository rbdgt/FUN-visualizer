/**
 * Shared engine types.
 *
 * Domain rule: every signal in the V.A.S.T. FUN system is a bipolar control value in
 * [-1, +1] (or unipolar [0, +1], which is the same range with the negative half unused).
 * Nothing outside `src/engine` may import from the DOM, React or Web Audio.
 */

/**
 * Synth models whose FUN equation set we distinguish. The equation registry tags every
 * entry with the models it is available on, so the UI can hide or badge equations that
 * did not exist on a given instrument.
 */
export type SynthModelId =
  | 'k2000'
  | 'k2500'
  | 'k2600'
  | 'k2661'
  | 'k2700'
  | 'k20xx'
  | 'pc3'
  | 'pc4'
  | 'forte'

/** The four function slots per layer. Hardware evaluates them in this order: FUN1 -> FUN4. */
export type FunSlotId = 'fun1' | 'fun2' | 'fun3' | 'fun4'

/**
 * Control sources that can feed a FUN input.
 *
 * `off` and `on` are the hardware constants: OFF maps to 0, ON maps to +1
 * (K25 Performance Guide ch.16, `warp4` and Diode sections).
 */
export type SignalSourceId =
  | 'off'
  | 'on'
  | 'velocity'
  | 'manualA'
  | 'manualB'
  | 'mwheel'
  | 'pwheel'
  | 'mpress'
  | 'data'
  | 'foot'
  | 'lfo1'
  | 'lfo2'
  | 'gphas1'
  | 'env2'
  | 'env3'
  | 'ampenv'
  | FunSlotId

/**
 * Whether a source only produces [0, +1] or the full [-1, +1].
 * Required by `Quantize b to a`, whose step count depends on input b's polarity.
 */
export type SourcePolarity = 'bipolar' | 'unipolar'

export interface SourceDefinition {
  id: SignalSourceId
  /** Name as shown on the hardware, e.g. "MWheel". */
  label: string
  polarity: SourcePolarity
  description: string
}

/** Equation groups exactly as chapter 16 of the K25 Performance Guide presents them. */
export type FunCategory =
  | 'sums'
  | 'multipliers'
  | 'rectify'
  | 'compare'
  | 'quantize'
  | 'filters'
  | 'weighted-difference'
  | 'recursive'
  | 'trig'
  | 'warp'
  | 'logic'
  | 'ramp-lfo'
  | 'chaotic-lfo'
  | 'sample-track'
  | 'diode'

/**
 * Per-slot state. One instance per FUN slot, owned by the engine.
 *
 * `y` is the FUN's own output from the previous evaluation - the hardware calls this "y"
 * and it starts at 0 when a note starts.
 */
export interface FunState {
  /** Previous output value (hardware "y"). Starts at 0. */
  y: number
  /** Previous value of input a (edge detection for sample & hold). */
  prevA: number
  /** Previous value of input b (edge detection, warp4 period comparison). */
  prevB: number
  /** Sample & hold / track & hold latch. */
  held: number
  /** One-pole filter memory for lowpass/hipass. */
  filter: number
  /** Phase accumulator in [-1, +1] for the six sawtooth-LFO equations. */
  phase: number
}

/** Input polarity context supplied by the engine on every evaluation. */
export interface FunEvalContext {
  aPolarity: SourcePolarity
  bPolarity: SourcePolarity
}

/**
 * `dt` is the evaluation period in seconds: 0.02 s (20 ms) for control-rate equations,
 * 0.001 s for the sawtooth-LFO equations, which are sampled once per engine tick.
 */
export type FunEvaluate = (
  a: number,
  b: number,
  state: FunState,
  dt: number,
  ctx: FunEvalContext,
) => number

export interface FunDefinitionBase {
  id: FunEquationId
  /** Label exactly as printed on the FUN page, e.g. "b / (1 - a)". */
  label: string
  /** Manual nickname where one exists, e.g. "Period Inverter". */
  name: string
  category: FunCategory
  /** Condensed manual wording. */
  description: string
  /** Models the equation is confirmed to exist on. */
  models: SynthModelId[]
  /** True only when the equation's existence was transcribed from a manual page. */
  verified: boolean
  /** "exact" when the manual states the math, "approximate" when only the behaviour is described. */
  precision: 'exact' | 'approximate'
  /** Provenance, e.g. "K25 Performance Guide ch.16 p.16-6". */
  source: string
  notes?: string
  /**
   * "control": evaluated every 20 ms (hardware). "tick": evaluated every engine tick,
   * used by the sawtooth LFOs so their waveform stays smooth.
   */
  evaluationRate: 'control' | 'tick'
}

export interface FunDefinition extends FunDefinitionBase {
  evaluate: FunEvaluate
}

export interface FunSlotConfig {
  id: FunSlotId
  inputA: SignalSourceId
  inputB: SignalSourceId
  equationId: FunEquationId
}

/**
 * Every FUN equation that exists on a Kurzweil K2500, transcribed from the K25
 * Performance Guide ch.16 (pp.16-2 .. 16-16). Listing the ids as a union makes the
 * implementation table and the definition table mutually exhaustive at compile time.
 */
export type FunEquationId =
  // weighted sums and differences
  | 'a_plus_b'
  | 'a_minus_b'
  | 'a_plus_b_div_2'
  | 'a_div_2_plus_b'
  | 'a_div_4_plus_b_div_2'
  | 'a_plus_2b_div_3'
  // multipliers
  | 'a_times_b'
  | 'neg_a_times_b'
  | 'a_times_10_pow_b'
  // rectified
  | 'abs_a_plus_b'
  | 'abs_a_minus_b'
  // compare
  | 'min_a_b'
  | 'max_a_b'
  // quantizer
  | 'quantize_b_to_a'
  // filters
  | 'lowpass_f_a_b'
  | 'hipass_f_a_b'
  // weighted difference
  | 'b_div_1_minus_a'
  // recursive
  | 'a_b_minus_y'
  | 'a_plus_b_squared'
  // trig
  | 'sin_a_plus_b'
  | 'cos_a_plus_b'
  | 'tri_a_plus_b'
  // warp
  | 'warp1'
  | 'warp2'
  | 'warp3'
  | 'warp4'
  | 'warp8'
  // logic
  | 'a_and_b'
  | 'a_or_b'
  // sawtooth LFOs
  | 'ramp_f_a_plus_b'
  | 'ramp_f_a_minus_b'
  | 'ramp_f_a_plus_b_div_4'
  | 'ramp_f_a_times_b'
  | 'ramp_f_neg_a_times_b'
  | 'ramp_f_a_times_10_pow_b'
  // chaotic LFOs
  | 'a_y_plus_b'
  | 'ay_plus_b'
  | 'a_plus_1_y_plus_b'
  | 'y_plus_a_y_plus_b'
  | 'a_abs_y_plus_b'
  // sample & track
  | 'sample_b_on_a'
  | 'sample_b_on_not_a'
  | 'track_b_while_a'
  | 'track_b_while_not_a'
  // diode
  | 'diode_a_minus_b'
  | 'diode_a_minus_b_plus_05'
  | 'diode_a_minus_b_minus_05'
  | 'diode_a_minus_b_plus_025'
  | 'diode_a_minus_b_minus_025'

/** Shapes offered by the visualizer's virtual LFOs. */
export type LfoWaveform = 'sine' | 'triangle' | 'square' | 'sawUp' | 'sawDown' | 'sampleHold'

export interface LfoConfig {
  waveform: LfoWaveform
  /** 0.05 .. 20 Hz (clamped by the engine). */
  rateHz: number
  /** true: -1..+1, false: 0..+1. */
  bipolar: boolean
  /** Cycle offset in 0..1, applied before shaping. */
  phaseOffset: number
}

export interface EnvelopeConfig {
  attackSec: number
  decaySec: number
  /** 0..1 */
  sustainLevel: number
  releaseSec: number
  /** true: -1..+1, false: 0..+1. */
  bipolar: boolean
}

/** Virtual controllers shared by every FUN slot. */
export interface ControllerConfig {
  pwheel: number
  mwheel: number
  mpress: number
  data: number
  foot: number
}

export interface SourcesConfig {
  manualA: number
  manualB: number
  /**
   * Note-on velocity in 0..+1 (MIDI 127 = +1.000). Peaks the envelope and is published
   * as a routable control source, the way VELOCITY is on the instrument.
   */
  velocity: number
  controllers: ControllerConfig
  lfo1: LfoConfig
  lfo2: LfoConfig
  env: EnvelopeConfig
  /** Envelope gate: true runs attack/decay/sustain, false releases. */
  gate: boolean
  /** Tempo used by the GPhas1 source. */
  tempoBpm: number
}

/** Every source id that is not a FUN slot. */
export type FixedSourceId = Exclude<SignalSourceId, FunSlotId>

/** Current value of every non-FUN source, in control units. */
export type SourceValues = Record<FixedSourceId, number>

export type EnvelopeStage = 'idle' | 'attack' | 'decay' | 'sustain' | 'release'

export interface LfoState {
  /** Normalised phase, 0..1. */
  phase: number
  /** Sample & hold latch. */
  held: number
  /** xorshift32 state so runs stay reproducible. */
  rng: number
}

export interface EnvelopeState {
  stage: EnvelopeStage
  level: number
}

/** Mutable state of the source rack. */
export interface SourceState {
  timeSec: number
  lfo1: LfoState
  lfo2: LfoState
  env: EnvelopeState
  /** GPhas1 phase, 0..1. */
  gphasPhase: number
}


