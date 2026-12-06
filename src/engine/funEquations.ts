// src/engine/funEquations.ts
/**
 * The FUN equations themselves: pure math, no React / DOM / Web Audio imports.
 *
 * Source of truth: Kurzweil "K25 Performance Guide", chapter 16 (FUNS), printed pages
 * 16-2 .. 16-16. Labels, provenance and per-model availability live in `funDefinitions.ts`.
 *
 * Conventions taken from the manual - do not change these without re-reading chapter 16:
 *  - Control rate: the hardware "runs the equation, calculates a new value of y" every
 *    20 ms, and "the first value for y is always 0" (p.16-8). Control-rate equations
 *    therefore receive dt = 0.02 s. The six sawtooth-LFO equations are sampled every
 *    engine tick (1 ms) so the waveform stays smooth while the frequency is latched.
 *  - Logic threshold: TRUE means "greater than +.5" (pp.16-12, 16-13), never "> 0".
 *  - Constants: OFF = 0, ON = +1 (p.16-12 warp4, p.16-15 Diode).
 *  - Order: FUN1 -> FUN4; a FUN used as another FUN's input is read at its previous
 *    value, which costs one evaluation cycle (p.16-16).
 *  - Every output is clamped to [-1, +1]; NaN collapses to 0.
 */
import type { FunEquationId, FunEvaluate, FunState } from './types'
import {
  clampBipolar,
  clampUnit,
  fromInt16,
  isTrue,
  onePoleAlpha,
  toInt16,
  wrapBipolar,
} from './math'

/** Two-segment linear transfer behind warp1 ("Vari-slope") and warp2 ("Slant-square"). */
function variSlope(x: number, a: number): number {
  const av = clampBipolar(a)
  const xv = clampBipolar(x)
  if (xv < av) return clampBipolar((xv - av) / (1 + av))
  const den = 1 - av
  if (den < 1e-6) return 1
  return clampBipolar((xv - av) / den)
}

/** Cutoff in Hz for lowpass/hipass at cutoff input `a`. Chapter 16 describes the curve, not the formula. */
function filterCutoffHz(a: number): number {
  return 2 * Math.pow(10, 1.5 * clampBipolar(a))
}

/** Advance a sawtooth-LFO phase by one tick. Frequency comes from the equation's own combination. */
function advanceSaw(frequencyHz: number, state: FunState, dt: number): number {
  const f = Number.isFinite(frequencyHz) ? frequencyHz : 0
  state.phase = wrapBipolar(state.phase + 2 * f * dt)
  return state.phase
}

export const FUN_IMPLEMENTATIONS: Record<FunEquationId, FunEvaluate> = {
  // ---------------------------------------------------------------- weighted sums
  a_plus_b: (a, b) => clampBipolar(a + b),
  a_minus_b: (a, b) => clampBipolar(a - b),
  a_plus_b_div_2: (a, b) => clampBipolar((a + b) / 2),
  a_div_2_plus_b: (a, b) => clampBipolar(a / 2 + b),
  a_div_4_plus_b_div_2: (a, b) => clampBipolar(a / 4 + b / 2),
  a_plus_2b_div_3: (a, b) => clampBipolar((a + 2 * b) / 3),

  // ---------------------------------------------------------------- multipliers
  a_times_b: (a, b) => clampBipolar(a * b),
  neg_a_times_b: (a, b) => clampBipolar(-a * b),
  // p.16-5: "a x (10^(2b) / 100)" - a gain scaler of -1..+1 down to .0001 at b = -1.
  a_times_10_pow_b: (a, b) => clampBipolar((a * Math.pow(10, 2 * clampBipolar(b))) / 100),

  // ---------------------------------------------------------------- rectified
  abs_a_plus_b: (a, b) => clampBipolar(Math.abs(a + b)),
  abs_a_minus_b: (a, b) => clampBipolar(Math.abs(a - b)),

  // ---------------------------------------------------------------- compare
  min_a_b: (a, b) => clampBipolar(Math.min(a, b)),
  max_a_b: (a, b) => clampBipolar(Math.max(a, b)),

  // ---------------------------------------------------------------- quantizer
  /**
   * p.16-6 step table: the number of steps is read from input a and depends on whether
   * input b is unipolar (1..16 steps) or bipolar (1..8). `a` below .0625 means "1 (no
   * effect)", which is a straight pass-through rather than a one-step staircase.
   */
  quantize_b_to_a: (a, b, _state, _dt, ctx) => {
    const av = clampUnit(a)
    const bipolarB = ctx.bPolarity === 'bipolar'
    const maxSteps = bipolarB ? 8 : 16
    // p.16-6 table: steps = ceil(a x max), so a = 0 stays at "1 (no effect)".
    const steps = Math.min(maxSteps, Math.max(1, Math.ceil(av * maxSteps)))
    if (steps <= 1) return clampBipolar(b)
    if (bipolarB) {
      const u = (clampBipolar(b) + 1) / 2
      return clampBipolar(2 * (Math.round(u * steps) / steps) - 1)
    }
    return clampBipolar(Math.round(clampUnit(b) * steps) / steps)
  },
  // ---------------------------------------------------------------- filters
  // pp.16-7/16-8 describe behaviour only ("at low values for input a ... slowly sweep down"),
  // so the cutoff curve below is an approximation that reproduces the four published graphs.
  lowpass_f_a_b: (a, b, state, dt) => {
    const alpha = onePoleAlpha(filterCutoffHz(a), dt)
    state.filter = clampBipolar(state.filter + alpha * (clampBipolar(b) - state.filter))
    return state.filter
  },
  hipass_f_a_b: (a, b, state, dt) => {
    const alpha = onePoleAlpha(filterCutoffHz(a), dt)
    state.filter = clampBipolar(state.filter + alpha * (clampBipolar(b) - state.filter))
    return clampBipolar(b - state.filter)
  },

  // ---------------------------------------------------------------- weighted difference
  // p.16-8. b / (1 - a) with a = 1 saturates to +/-1 and 0/0 collapses to 0.
  b_div_1_minus_a: (a, b) => clampBipolar(b / (1 - a)),

  // ---------------------------------------------------------------- recursive
  a_b_minus_y: (a, b, state) => clampBipolar(a * (clampBipolar(b) - state.y)),
  a_plus_b_squared: (a, b) => clampBipolar((a + b) * (a + b)),

  // ---------------------------------------------------------------- trig
  sin_a_plus_b: (a, b) => clampBipolar(Math.sin(Math.PI * (a + b))),
  cos_a_plus_b: (a, b) => clampBipolar(Math.cos(Math.PI * (a + b))),
  tri_a_plus_b: (a, b) =>
    clampBipolar((2 / Math.PI) * Math.asin(Math.sin((Math.PI / 2) * (a + b)))),

  // ---------------------------------------------------------------- warp
  // warp1 "Vari-slope", warp2 "Slant-square": the manual describes the transfer, not the
  // curve. These two-segment variants reproduce "saw in -> triangle / square out".
  warp1: (a, b) => variSlope(b, a),
  warp2: (a, b) => clampBipolar(3 * variSlope(b, a)),
  // warp3 "Variable Inverter": bitwise XOR of the two values' signed 16-bit forms (p.16-11).
  warp3: (a, b) => fromInt16(toInt16(a) ^ toInt16(b)),
  // warp4 "Period Inverter": compares b with its previous value; a jump larger than input a
  // inverts the current value (p.16-12). Relies on the engine updating state.prevB.
  warp4: (a, b, state) => {
    const jumped = Math.abs(clampBipolar(b) - state.prevB) > clampBipolar(a)
    return clampBipolar(jumped ? -b : b)
  },
  // warp8: a * b * 8, wrapped (not clipped) back into [-1, +1] (p.16-12).
  warp8: (a, b) => wrapBipolar(a * b * 8),

  // ---------------------------------------------------------------- logic
  a_and_b: (a, b) => (isTrue(a) && isTrue(b) ? 1 : 0),
  a_or_b: (a, b) => (isTrue(a) || isTrue(b) ? 1 : 0),

  // ---------------------------------------------------------------- sawtooth LFOs
  // pp.16-13: the combination is multiplied by 25 to give the LFO frequency in Hz;
  // a positive result is a rising sawtooth, a negative result a falling one.
  ramp_f_a_plus_b: (a, b, state, dt) => advanceSaw(25 * (a + b), state, dt),
  ramp_f_a_minus_b: (a, b, state, dt) => advanceSaw(25 * (a - b), state, dt),
  ramp_f_a_plus_b_div_4: (a, b, state, dt) => advanceSaw((25 * (a + b)) / 4, state, dt),
  ramp_f_a_times_b: (a, b, state, dt) => advanceSaw(25 * a * b, state, dt),
  ramp_f_neg_a_times_b: (a, b, state, dt) => advanceSaw(25 * -a * b, state, dt),
  ramp_f_a_times_10_pow_b: (a, b, state, dt) =>
    advanceSaw(25 * a * Math.pow(10, clampBipolar(b)), state, dt),

  // ---------------------------------------------------------------- chaotic LFOs
  a_y_plus_b: (a, b, state) => clampBipolar(a * (state.y + b)),
  ay_plus_b: (a, b, state) => clampBipolar(a * state.y + b),
  a_plus_1_y_plus_b: (a, b, state) => clampBipolar((a + 1) * state.y + b),
  y_plus_a_y_plus_b: (a, b, state) => clampBipolar(state.y + a * (state.y + b)),
  a_abs_y_plus_b: (a, b, state) => clampBipolar(a * Math.abs(state.y) + b),

  // ---------------------------------------------------------------- sample & track
  sample_b_on_a: (a, b, state) => {
    if (!isTrue(state.prevA) && isTrue(a)) state.held = clampBipolar(b)
    return state.held
  },
  sample_b_on_not_a: (a, b, state) => {
    if (isTrue(state.prevA) && !isTrue(a)) state.held = clampBipolar(b)
    return state.held
  },
  track_b_while_a: (a, b, state) => {
    if (isTrue(a)) state.held = clampBipolar(b)
    return state.held
  },
  track_b_while_not_a: (a, b, state) => {
    if (!isTrue(a)) state.held = clampBipolar(b)
    return state.held
  },

  // ---------------------------------------------------------------- diode
  // pp.16-14/16-15: negatives map to 0; the +-0.5 / +-0.25 variants offset the result.
  diode_a_minus_b: (a, b) => clampBipolar(Math.max(0, a - b)),
  diode_a_minus_b_plus_05: (a, b) => clampBipolar(Math.max(0, a - b + 0.5)),
  diode_a_minus_b_minus_05: (a, b) => clampBipolar(Math.max(0, a - b - 0.5)),
  diode_a_minus_b_plus_025: (a, b) => clampBipolar(Math.max(0, a - b + 0.25)),
  diode_a_minus_b_minus_025: (a, b) => clampBipolar(Math.max(0, a - b - 0.25)),
}

