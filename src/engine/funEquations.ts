import { FunDefinition, FunState } from './types';
import { clampBipolar } from './math';

/**
 * Helper for V.A.S.T. Warp 1–8 nonlinear waveshaping curves.
 * Maps a bipolar signal x in [-1, 1] through harmonic/Chebyshev-style folds.
 */
function applyWarp(x: number, order: number): number {
  const clamped = clampBipolar(x);
  // V.A.S.T. warp functions progressively fold/multiply phase across [-1, 1]
  return clampBipolar(Math.sin((order + 1) * (Math.PI / 2) * clamped));
}

export const FUN_EQUATIONS: FunDefinition[] = [
  // =========================================================================
  // 1. ARITHMETIC & SCALING
  // =========================================================================
  {
    id: 'a_plus_b',
    label: 'a + b',
    name: 'Sum',
    category: 'arithmetic',
    description: 'Adds inputs A and B with hard clipping at ±1.0.',
    evaluate: (a, b) => clampBipolar(a + b),
  },
  {
    id: 'a_minus_b',
    label: 'a - b',
    name: 'Difference',
    category: 'arithmetic',
    description: 'Subtracts input B from input A.',
    evaluate: (a, b) => clampBipolar(a - b),
  },
  {
    id: 'a_plus_b_div_2',
    label: '(a + b) / 2',
    name: 'Average',
    category: 'arithmetic',
    description: 'Equal mix of A and B without clipping.',
    evaluate: (a, b) => clampBipolar((a + b) / 2),
  },
  {
    id: 'a_div_2_plus_b',
    label: 'a/2 + b',
    name: 'Half A Plus B',
    category: 'arithmetic',
    description: 'Scales A by 0.5 and adds full-scale B.',
    evaluate: (a, b) => clampBipolar(a / 2 + b),
  },
  {
    id: 'a_div_4_plus_b_div_2',
    label: 'a/4 + b/2',
    name: 'Quarter A Plus Half B',
    category: 'arithmetic',
    description: 'Weighted attenuation mix (25% A + 50% B).',
    evaluate: (a, b) => clampBipolar(a / 4 + b / 2),
  },
  {
    id: 'a_plus_2b_div_3',
    label: '(a + 2b) / 3',
    name: 'Weighted 1:2 Average',
    category: 'arithmetic',
    description: 'Normalized weighted mix favoring B (1 part A, 2 parts B).',
    evaluate: (a, b) => clampBipolar((a + 2 * b) / 3),
  },
  {
    id: 'ab',
    label: 'ab',
    name: 'Ring Multiply',
    category: 'arithmetic',
    description: 'Multiplies A and B (four-quadrant ring modulation).',
    evaluate: (a, b) => clampBipolar(a * b),
  },
  {
    id: 'neg_ab',
    label: '-ab',
    name: 'Inverted Ring Multiply',
    category: 'arithmetic',
    description: 'Inverted product of A and B.',
    evaluate: (a, b) => clampBipolar(-(a * b)),
  },
  {
    id: 'a_div_b',
    label: 'a / b',
    name: 'Ratio',
    category: 'arithmetic',
    description: 'Divides A by B with zero-denominator protection.',
    evaluate: (a, b) => {
      if (Math.abs(b) < 1e-6) return a >= 0 ? 1 : -1;
      return clampBipolar(a / b);
    },
  },
  {
    id: 'b_div_1_minus_a',
    label: 'b / (1 - a)',
    name: 'Hyperbolic Scale',
    category: 'arithmetic',
    description: 'Exponential-like expansion of B as A approaches +1.0.',
    evaluate: (a, b) => {
      const denom = 1 - a;
      if (Math.abs(denom) < 1e-6) return b >= 0 ? 1 : -1;
      return clampBipolar(b / denom);
    },
  },
  {
    id: 'a_times_10_pow_b',
    label: 'a * 10^b',
    name: 'Decade Exponential Scale',
    category: 'arithmetic',
    description: 'Scales A by 10^B (0.1x at B=-1, 1x at B=0, 10x at B=+1).',
    evaluate: (a, b) => clampBipolar(a * Math.pow(10, b)),
  },
  {
    id: 'a_plus_b_squared',
    label: '(a + b)^2',
    name: 'Squared Sum',
    category: 'arithmetic',
    description: 'Unipolar parabolic curve of (a + b).',
    evaluate: (a, b) => clampBipolar(Math.pow(a + b, 2)),
  },
  {
    id: 'a_squared_minus_b',
    label: 'a^2 - b',
    name: 'Squared A Minus B',
    category: 'arithmetic',
    description: 'Parabolic unipolar A offset downward by B.',
    evaluate: (a, b) => clampBipolar(a * a - b),
  },

  // =========================================================================
  // 2. SHAPING, RECTIFICATION & QUANTIZATION
  // =========================================================================
  {
    id: 'abs_a_plus_b',
    label: '|a + b|',
    name: 'Full-Wave Rectified Sum',
    category: 'shaping',
    description: 'Folds negative values of (a + b) into positive values.',
    evaluate: (a, b) => clampBipolar(Math.abs(a + b)),
  },
  {
    id: 'abs_a_minus_b',
    label: '|a - b|',
    name: 'Absolute Difference',
    category: 'shaping',
    description: 'Distance between signals A and B (always >= 0).',
    evaluate: (a, b) => clampBipolar(Math.abs(a - b)),
  },
  {
    id: 'min_a_b',
    label: 'min(a, b)',
    name: 'Minimum',
    category: 'shaping',
    description: 'Outputs whichever input is lower at each instant.',
    evaluate: (a, b) => clampBipolar(Math.min(a, b)),
  },
  {
    id: 'max_a_b',
    label: 'max(a, b)',
    name: 'Maximum',
    category: 'shaping',
    description: 'Outputs whichever input is higher at each instant.',
    evaluate: (a, b) => clampBipolar(Math.max(a, b)),
  },
  {
    id: 'diode_a_minus_b',
    label: 'diode(a - b)',
    name: 'Half-Wave Diode',
    category: 'shaping',
    description: 'Passes (a - b) when > 0; clamps negative values to 0.',
    evaluate: (a, b) => clampBipolar(Math.max(0, a - b)),
  },
  {
    id: 'diode_a_minus_b_plus_05',
    label: 'diode(a - b + .5)',
    name: 'Biased Diode (+0.5)',
    category: 'shaping',
    description: 'Half-wave rectifier with a +0.5 threshold offset.',
    evaluate: (a, b) => clampBipolar(Math.max(0, a - b + 0.5)),
  },
  {
    id: 'diode_a_minus_b_plus_025',
    label: 'diode(a - b + .25)',
    name: 'Biased Diode (+0.25)',
    category: 'shaping',
    description: 'Half-wave rectifier with a +0.25 threshold offset.',
    evaluate: (a, b) => clampBipolar(Math.max(0, a - b + 0.25)),
  },
  {
    id: 'quantize_b_to_a',
    label: 'quantize B to A',
    name: 'Bit/Step Quantizer',
    category: 'shaping',
    description: 'Quantizes signal B into discrete steps controlled by A.',
    evaluate: (a, b) => {
      // Map A in [-1, 1] to step count between 2 and 32
      const steps = Math.max(2, Math.round(((a + 1) / 2) * 30 + 2));
      return clampBipolar(Math.round(b * steps) / steps);
    },
  },

  // =========================================================================
  // 3. TRIGONOMETRIC & WARP FUNCTIONS
  // =========================================================================
  {
    id: 'sin_a_plus_b',
    label: 'sin(a + b)',
    name: 'Sine Wavefolder',
    category: 'trig-warp',
    description: 'Applies sin(pi * (a + b)) for smooth harmonic folding.',
    evaluate: (a, b) => clampBipolar(Math.sin(Math.PI * (a + b))),
  },
  {
    id: 'cos_a_plus_b',
    label: 'cos(a + b)',
    name: 'Cosine Wavefolder',
    category: 'trig-warp',
    description: 'Applies cos(pi * (a + b)) (90-degree phase-shifted fold).',
    evaluate: (a, b) => clampBipolar(Math.cos(Math.PI * (a + b))),
  },
  {
    id: 'tri_a_plus_b',
    label: 'tri(a + b)',
    name: 'Triangle Wavefolder',
    category: 'trig-warp',
    description: 'Linear triangle wavefolding of (a + b) across ±1.0.',
    evaluate: (a, b) => {
      const x = a + b;
      // Triangle wave of period 4 centered at 0, peak ±1 at ±1
      const folded = (2 / Math.PI) * Math.asin(Math.sin((Math.PI / 2) * x));
      return clampBipolar(folded);
    },
  },
  {
    id: 'warp1',
    label: 'warp1(a, b)',
    name: 'Warp 1 (2nd Harmonic Fold)',
    category: 'trig-warp',
    description: 'Nonlinear 2-stage fold of (a + b).',
    evaluate: (a, b) => applyWarp(a + b, 1),
  },
  {
    id: 'warp2',
    label: 'warp2(a, b)',
    name: 'Warp 2 (3rd Harmonic Fold)',
    category: 'trig-warp',
    description: 'Nonlinear 3-stage fold of (a + b).',
    evaluate: (a, b) => applyWarp(a + b, 2),
  },
  {
    id: 'warp3',
    label: 'warp3(a, b)',
    name: 'Warp 3 (4th Harmonic Fold)',
    category: 'trig-warp',
    description: 'Nonlinear 4-stage fold of (a + b).',
    evaluate: (a, b) => applyWarp(a + b, 3),
  },
  {
    id: 'warp4',
    label: 'warp4(a, b)',
    name: 'Warp 4 (5th Harmonic Fold)',
    category: 'trig-warp',
    description: 'Nonlinear 5-stage fold of (a + b).',
    evaluate: (a, b) => applyWarp(a + b, 4),
  },
  {
    id: 'warp5',
    label: 'warp5(a, b)',
    name: 'Warp 5 (Product Fold 2)',
    category: 'trig-warp',
    description: 'Nonlinear 2-stage fold driven by product (a * b).',
    evaluate: (a, b) => applyWarp(a * b, 2),
  },
  {
    id: 'warp6',
    label: 'warp6(a, b)',
    name: 'Warp 6 (Product Fold 3)',
    category: 'trig-warp',
    description: 'Nonlinear 3-stage fold driven by product (a * b).',
    evaluate: (a, b) => applyWarp(a * b, 3),
  },
  {
    id: 'warp7',
    label: 'warp7(a, b)',
    name: 'Warp 7 (Difference Fold 3)',
    category: 'trig-warp',
    description: 'Nonlinear 3-stage fold driven by difference (a - b).',
    evaluate: (a, b) => applyWarp(a - b, 3),
  },
  {
    id: 'warp8',
    label: 'warp8(a, b)',
    name: 'Warp 8 (Dense Multi-Fold)',
    category: 'trig-warp',
    description: 'High-density 6-stage wavefolder on (a + b).',
    evaluate: (a, b) => applyWarp(a + b, 6),
  },

  // =========================================================================
  // 4. LOGIC, COMPARATORS & SAMPLE/TRACK
  // =========================================================================
  {
    id: 'a_and_b',
    label: 'a AND b',
    name: 'Logical AND',
    category: 'logic-sample',
    description: 'Outputs +1.0 when both A > 0 and B > 0; otherwise 0.0.',
    evaluate: (a, b) => (a > 0 && b > 0 ? 1 : 0),
  },
  {
    id: 'a_or_b',
    label: 'a OR b',
    name: 'Logical OR',
    category: 'logic-sample',
    description: 'Outputs +1.0 when either A > 0 or B > 0; otherwise 0.0.',
    evaluate: (a, b) => (a > 0 || b > 0 ? 1 : 0),
  },
  {
    id: 'a_xor_b',
    label: 'a XOR b',
    name: 'Logical XOR',
    category: 'logic-sample',
    description: 'Outputs +1.0 when exactly one of A or B is > 0; otherwise 0.0.',
    evaluate: (a, b) => ((a > 0) !== (b > 0) ? 1 : 0),
  },
  {
    id: 'a_gt_b',
    label: 'a > b',
    name: 'Comparator (A > B)',
    category: 'logic-sample',
    description: 'Outputs +1.0 when A > B, else -1.0 (PWM / gate generator).',
    evaluate: (a, b) => (a > b ? 1 : -1),
  },
  {
    id: 'sample_b_on_a',
    label: 'Sample B On A',
    name: 'Sample & Hold (Rising A)',
    category: 'logic-sample',
    description: 'Samples and holds B whenever A crosses upward past 0.',
    evaluate: (a, b, state: FunState) => {
      if (state.prevA <= 0 && a > 0) {
        state.heldValue = clampBipolar(b);
      }
      return state.heldValue;
    },
  },
  {
    id: 'sample_b_on_not_a',
    label: 'Sample B On ~A',
    name: 'Sample & Hold (Falling A)',
    category: 'logic-sample',
    description: 'Samples and holds B whenever A crosses downward past 0.',
    evaluate: (a, b, state: FunState) => {
      if (state.prevA >= 0 && a < 0) {
        state.heldValue = clampBipolar(b);
      }
      return state.heldValue;
    },
  },
  {
    id: 'track_b_while_a',
    label: 'Track B While A',
    name: 'Track & Hold (While A > 0)',
    category: 'logic-sample',
    description: 'Passes B while A > 0; holds last value while A <= 0.',
    evaluate: (a, b, state: FunState) => {
      if (a > 0) {
        state.heldValue = clampBipolar(b);
      }
      return state.heldValue;
    },
  },
  {
    id: 'track_b_while_not_a',
    label: 'Track B While ~A',
    name: 'Track & Hold (While A <= 0)',
    category: 'logic-sample',
    description: 'Passes B while A <= 0; holds last value while A > 0.',
    evaluate: (a, b, state: FunState) => {
      if (a <= 0) {
        state.heldValue = clampBipolar(b);
      }
      return state.heldValue;
    },
  },

  // =========================================================================
  // 5. FILTERS & RAMPS
  // =========================================================================
  {
    id: 'lowpass_f_a_b',
    label: 'lowpass(f=a, b)',
    name: '1-Pole Lowpass (Slew)',
    category: 'filter-ramp',
    description: 'Smooths signal B with cutoff frequency controlled by A.',
    evaluate: (a, b, state: FunState, dt: number) => {
      const freqHz = Math.pow(10, clampBipolar(a) * 1.5) * 2;
      const alpha = 1 - Math.exp(-2 * Math.PI * freqHz * dt);
      state.filterState = clampBipolar(state.filterState + alpha * (b - state.filterState));
      return state.filterState;
    },
  },
  {
    id: 'hipass_f_a_b',
    label: 'hipass(f=a, b)',
    name: '1-Pole Highpass (DC Blocker)',
    category: 'filter-ramp',
    description: 'Extracts rapid transitions in B with cutoff set by A.',
    evaluate: (a, b, state: FunState, dt: number) => {
      const freqHz = Math.pow(10, clampBipolar(a) * 1.5) * 2;
      const alpha = 1 - Math.exp(-2 * Math.PI * freqHz * dt);
      state.filterState = state.filterState + alpha * (b - state.filterState);
      return clampBipolar(b - state.filterState);
    },
  },
  {
    id: 'ramp_a_reset_b',
    label: 'ramp(rate=a, rst=b)',
    name: 'Triggered Ramp Generator',
    category: 'filter-ramp',
    description: 'Ramps from -1 to +1 at rate A; resets to -1 when B crosses > 0.',
    evaluate: (a, b, state: FunState, dt: number) => {
      if (state.prevB <= 0 && b > 0) {
        state.rampPhase = -1;
      } else {
        const rateHz = Math.max(0.05, (a + 1) * 5); // 0.05 Hz to 10 Hz
        state.rampPhase = Math.min(1, state.rampPhase + 2 * rateHz * dt);
      }
      return clampBipolar(state.rampPhase);
    },
  },
  {
    id: 'lfo_ramp_a_b',
    label: 'saw(rate=a, sync=b)',
    name: 'Free-Running / Synced Saw',
    category: 'filter-ramp',
    description: 'Cycles continuously [-1, +1] at rate A; hard-syncs on rising B.',
    evaluate: (a, b, state: FunState, dt: number) => {
      if (state.prevB <= 0 && b > 0) {
        state.rampPhase = -1;
      } else {
        const rateHz = Math.max(0.05, (a + 1) * 5);
        state.rampPhase += 2 * rateHz * dt;
        if (state.rampPhase > 1) state.rampPhase -= 2;
      }
      return clampBipolar(state.rampPhase);
    },
  },

  // =========================================================================
  // 6. FEEDBACK EQUATIONS (STATEFUL y[n-1])
  // =========================================================================
  {
    id: 'a_times_b_minus_y',
    label: 'a(b - y)',
    name: 'Feedback Difference Scale',
    category: 'feedback',
    description: 'Scales error (b - prevY) by A; creates damped lag or oscillation.',
    evaluate: (a, b, state: FunState) => clampBipolar(a * (b - state.prevY)),
  },
  {
    id: 'a_times_y_plus_b',
    label: 'a(y + b)',
    name: 'Feedback Sum Scale',
    category: 'feedback',
    description: 'Multiplies (prevY + b) by A; classic V.A.S.T. recursive shaper.',
    evaluate: (a, b, state: FunState) => clampBipolar(a * (state.prevY + b)),
  },
  {
    id: 'ay_plus_b',
    label: 'ay + b',
    name: 'Leaky Integrator',
    category: 'feedback',
    description: 'Scales previous output by A and adds B (exponential smoothing when |a| < 1).',
    evaluate: (a, b, state: FunState) => clampBipolar(a * state.prevY + b),
  },
  {
    id: 'a_plus_1_y_plus_b',
    label: '(a + 1)y + b',
    name: 'Bipolar-Centered Integrator',
    category: 'feedback',
    description: 'Unity feedback at A=0; decays when A < 0, grows/saturates when A > 0.',
    evaluate: (a, b, state: FunState) => clampBipolar((a + 1) * state.prevY + b),
  },
  {
    id: 'y_plus_a_y_plus_b',
    label: 'y + a(y + b)',
    name: 'Recursive Delta Accumulator',
    category: 'feedback',
    description: 'Adds a*(prevY + b) to prevY; generates chaotic oscillations or ramps.',
    evaluate: (a, b, state: FunState) => clampBipolar(state.prevY + a * (state.prevY + b)),
  },
  {
    id: 'a_abs_y_plus_b',
    label: 'a|y| + b',
    name: 'Rectified Feedback',
    category: 'feedback',
    description: 'Feeds back rectified |prevY| scaled by A plus B.',
    evaluate: (a, b, state: FunState) => clampBipolar(a * Math.abs(state.prevY) + b),
  },
  {
    id: 'y_minus_a_b',
    label: 'y - ab',
    name: 'Product Integrator',
    category: 'feedback',
    description: 'Accumulates -(a * b) onto previous output Y.',
    evaluate: (a, b, state: FunState) => clampBipolar(state.prevY - a * b),
  },
];

export const FUN_EQUATION_MAP = new Map<string, FunDefinition>(
  FUN_EQUATIONS.map((fn) => [fn.id, fn])
);