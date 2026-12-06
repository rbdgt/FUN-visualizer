// src/engine/funDefinitions.ts
/**
 * Labels, descriptions, categories and provenance for every FUN equation.
 *
 * Every entry here was transcribed from Kurzweil "K25 Performance Guide", chapter 16
 * (FUNS), pages 16-2 .. 16-16 - the same chapter that documents the 20 ms control rate
 * and the "FUN1 -> FUN4" evaluation order. Nothing here is invented: equations that are
 * not on the instrument (extra comparators, gate XOR, triggered ramps, unlisted mixers)
 * are deliberately absent.
 */
import type { FunCategory, FunDefinitionBase, FunEquationId, SynthModelId } from './types'

const MG = 'K25 Performance Guide ch.16'
const P4 = MG + ' p.16-4'
const P5 = MG + ' p.16-5'
const P6 = MG + ' p.16-6'
const P7 = MG + ' p.16-7'
const P8 = MG + ' p.16-8'
const P9 = MG + ' p.16-9'
const P10 = MG + ' p.16-10'
const P11 = MG + ' p.16-11'
const P12 = MG + ' p.16-12'
const P13 = MG + ' p.16-13'
const P14 = MG + ' p.16-14'
const P15 = MG + ' p.16-15'

/**
 * The K2000 and K2500 share the FUN page layout and equation names: the Cowell FUNs
 * tutorials in RESOURCES/ quote "Quantize b to a" and "|a+b|" from K2000 manual p.16-7,
 * the same page numbers as the K2500. K2000 membership is inferred, not transcribed -
 * see docs/fun-research.md.
 */
const K2_SERIES: SynthModelId[] = ['k2000', 'k2500']

interface DefInput {
  id: FunEquationId
  label: string
  name: string
  category: FunCategory
  description: string
  source: string
  precision?: 'exact' | 'approximate'
  evaluationRate?: 'control' | 'tick'
  notes?: string
  verified?: boolean
  models?: SynthModelId[]
}

function def(input: DefInput): FunDefinitionBase {
  return {
    id: input.id,
    label: input.label,
    name: input.name,
    category: input.category,
    description: input.description,
    source: input.source,
    models: input.models ?? K2_SERIES,
    verified: input.verified ?? true,
    precision: input.precision ?? 'exact',
    evaluationRate: input.evaluationRate ?? 'control',
    notes: input.notes,
  }
}

export const FUN_DEFINITIONS: FunDefinitionBase[] = [
  // ------------------------- weighted sums and differences (p.16-4)
  def({
    id: 'a_plus_b',
    label: 'a + b',
    name: 'Sum',
    category: 'sums',
    source: P4,
    description: 'a and b are added: a simple mixer. The output pins at +1 or -1 fairly quickly.',
  }),
  def({
    id: 'a_minus_b',
    label: 'a - b',
    name: 'Difference',
    category: 'sums',
    source: P4,
    description: 'b is subtracted from a, reversing the effect of the control source on b.',
  }),
  def({
    id: 'a_plus_b_div_2',
    label: '(a + b) / 2',
    name: 'Average',
    category: 'sums',
    source: P4,
    description: 'a and b are added and halved, so the output reaches +1 or -1 half as often as a + b.',
  }),
  def({
    id: 'a_div_2_plus_b',
    label: 'a / 2 + b',
    name: 'Half A Plus B',
    category: 'sums',
    source: P4,
    description: 'a is halved and added to b: input a has half the effect of input b.',
  }),
  def({
    id: 'a_div_4_plus_b_div_2',
    label: 'a / 4 + b / 2',
    name: 'Quarter A Half B',
    category: 'sums',
    source: P4,
    description: 'a/4 + b/2: a has half the effect of b, and the result is half the previous equation.',
  }),
  def({
    id: 'a_plus_2b_div_3',
    label: '(a + 2b) / 3',
    name: 'Weighted Average',
    category: 'sums',
    source: P4,
    description: '(a + 2b) / 3: a has half the effect of b, with more total effect than the previous equation.',
  }),

  // ------------------------- multipliers (pp.16-4, 16-5)
  def({
    id: 'a_times_b',
    label: 'a * b',
    name: 'Multiply',
    category: 'multipliers',
    source: P4,
    description: 'a and b are multiplied; equivalent to a Src2/DptCtl pair with MinDpt set to 0.',
  }),
  def({
    id: 'neg_a_times_b',
    label: '-a * b',
    name: 'Inverted Multiply',
    category: 'multipliers',
    source: P4,
    description: 'a is multiplied by -1 then by b, reversing the effect of the control source on a.',
  }),
  def({
    id: 'a_times_10_pow_b',
    label: 'a * 10^b',
    name: 'Exponential Scale',
    category: 'multipliers',
    source: P5,
    description:
      'Really a x (10^(2b) / 100): scales a from .0001 (b = -1) through .01 (b = 0) to 1 (b = +1).',
    notes: 'pp.16-5: a change of 1 in b gives a hundredfold change in the output.',
  }),

  // ------------------------- rectified (pp.16-5, 16-6)
  def({
    id: 'abs_a_plus_b',
    label: '| a + b |',
    name: 'Rectified Sum',
    category: 'rectify',
    source: P5,
    description: 'a and b are added and the absolute value taken, making the FUN unipolar.',
  }),
  def({
    id: 'abs_a_minus_b',
    label: '| a - b |',
    name: 'Rectified Difference',
    category: 'rectify',
    source: P6,
    description: 'b is subtracted from a and the absolute value taken; also unipolar.',
  }),
  // ------------------------- compare (p.16-6)
  def({
    id: 'min_a_b',
    label: 'min (a, b)',
    name: 'Minimum',
    category: 'compare',
    source: P6,
    description: 'The smaller input becomes the output; useful for limiting the range of a control source.',
  }),
  def({
    id: 'max_a_b',
    label: 'max (a, b)',
    name: 'Maximum',
    category: 'compare',
    source: P6,
    description: 'The larger input becomes the output.',
  }),

  // ------------------------- quantizer (p.16-6)
  def({
    id: 'quantize_b_to_a',
    label: 'Quantize b to a',
    name: 'Step Quantizer',
    category: 'quantize',
    source: P6,
    description:
      'Turns b into a stepped source; a sets the step count: 1..16 for unipolar b, 1..8 for bipolar b.',
    precision: 'approximate',
    notes:
      'Step counts come from the printed table on p.16-6 (a <= .0625 means "1, no effect"). The level mapping is ' +
      'inferred from that table plus the Cowell tutorial note that the first step lands at 1/16 of the range.',
  }),

  // ------------------------- filters (pp.16-7, 16-8)
  def({
    id: 'lowpass_f_a_b',
    label: 'lowpass (f = a, b)',
    name: 'One-pole Lowpass',
    category: 'filters',
    source: P7,
    description: 'Passes the low frequencies of b according to a; low a means slow tracking of b.',
    precision: 'approximate',
    notes: 'Chapter 16 prints four response graphs but no cutoff formula; the cutoff curve is fitted to them.',
  }),
  def({
    id: 'hipass_f_a_b',
    label: 'hipass (f = a, b)',
    name: 'One-pole Highpass',
    category: 'filters',
    source: P8,
    description: 'Removes low values of b according to a: a jump in b peaks quickly, then slowly decays.',
    precision: 'approximate',
    notes: 'Cutoff curve fitted to the four published graphs; chapter 16 gives no formula.',
  }),

  // ------------------------- weighted difference (p.16-8)
  def({
    id: 'b_div_1_minus_a',
    label: 'b / (1 - a)',
    name: 'Weighted Difference',
    category: 'weighted-difference',
    source: P8,
    description: 'a is subtracted from 1 and b divided by the difference, giving strongly asymmetric results.',
    notes: 'a = +1 saturates to +/-1; the 0/0 case collapses to 0.',
  }),

  // ------------------------- recursive (p.16-8)
  def({
    id: 'a_b_minus_y',
    label: 'a(b-y)',
    name: 'Feedback Difference',
    category: 'recursive',
    source: P8,
    description:
      'y is replaced by a(b-y). With a = .5 and b = +1 the output walks .5, .25, .375 - the manual example.',
    notes: 'The first value of y is always 0 on note-on.',
  }),
  def({
    id: 'a_plus_b_squared',
    label: '(a + b)^2',
    name: 'Squared Sum',
    category: 'recursive',
    source: P8,
    description: 'a plus b squared: unipolar inputs bow downward at the midpoint, bipolar inputs rise at both ends.',
  }),

  // ------------------------- trig (p.16-9)
  def({
    id: 'sin_a_plus_b',
    label: 'sin (a + b)',
    name: 'Sine Shaper',
    category: 'trig',
    source: P9,
    description: 'Maps a sawtooth input into a sine shape; intended for sawtooth LFO or ramp inputs.',
  }),
  def({
    id: 'cos_a_plus_b',
    label: 'cos (a + b)',
    name: 'Cosine Shaper',
    category: 'trig',
    source: P9,
    description: 'Maps a sawtooth input into a cosine shape, 90 degrees from the sine.',
  }),
  def({
    id: 'tri_a_plus_b',
    label: 'tri (a + b)',
    name: 'Triangle Shaper',
    category: 'trig',
    source: P9,
    description: 'Maps a sawtooth input into a triangle shape.',
  }),
  // ------------------------- warp (pp.16-10 .. 16-12)
  def({
    id: 'warp1',
    label: 'warp1(a, b)',
    name: 'Vari-slope',
    category: 'warp',
    source: P10,
    description: 'Input a controls how b is mapped: a sawtooth on b becomes a triangle wave as a moves.',
    precision: 'approximate',
    notes: 'Manual describes "saw in -> triangle out" but prints no transfer formula; two-segment curve fitted to it.',
  }),
  def({
    id: 'warp2',
    label: 'warp2(a, b)',
    name: 'Slant-square',
    category: 'warp',
    source: P11,
    description: 'Like warp1 with gain, turning a sawtooth on b into a family of slanted square waves.',
    precision: 'approximate',
    notes: 'Transfer curve approximated from the description and the three published graphs.',
  }),
  def({
    id: 'warp3',
    label: 'warp3(a, b)',
    name: 'Variable Inverter',
    category: 'warp',
    source: P11,
    description:
      'XORs the 16-bit representations of a and b, so bits set in both cancel out. Erratic; best with a slow LFO on b.',
    precision: 'approximate',
    notes: 'p.16-11 defines the XOR on the 16-bit words and gives an (inconsistent) truth-table example; scale is inferred.',
  }),
  def({
    id: 'warp4',
    label: 'warp4(a, b)',
    name: 'Period Inverter',
    category: 'warp',
    source: P12,
    description:
      'Compares b with its previous value; if the change exceeds a, b is multiplied by -1. Removes discontinuities.',
    notes: 'With a = OFF (0) the signal inverts on every evaluation.',
  }),
  def({
    id: 'warp8',
    label: 'warp8(a, b)',
    name: 'Multiplier Wrap',
    category: 'warp',
    source: P12,
    description: 'a x b x 8, wrapped back into -1..+1 instead of clipped.',
    precision: 'approximate',
    notes:
      'p.16-12 table: -4.2 -> -.2, -.6 -> -.6, .4 -> .4, 2.6 -> .6 match a +/-2 wrap; -7.4 -> .4, -1.8 -> .8, ' +
      '1.2 -> -.2, 5.4 -> -.4 do not. Plain +/-2 wrap implemented; discrepancy logged in docs/fun-research.md.',
  }),

  // ------------------------- logic (pp.16-12, 16-13)
  def({
    id: 'a_and_b',
    label: 'a AND b',
    name: 'Logical AND',
    category: 'logic',
    source: P12,
    description: 'Outputs +1 when both a and b are greater than +.5, otherwise 0. An on/off switch for a layer.',
  }),
  def({
    id: 'a_or_b',
    label: 'a OR b',
    name: 'Logical OR',
    category: 'logic',
    source: P13,
    description: 'Outputs +1 when either a or b is greater than +.5, otherwise 0.',
  }),

  // ------------------------- sawtooth LFOs (p.16-13)
  def({
    id: 'ramp_f_a_plus_b',
    label: 'ramp(f=a + b)',
    name: 'Sawtooth LFO (a + b)',
    category: 'ramp-lfo',
    source: P13,
    description: 'Generates a sawtooth whose frequency in Hz is 25 x (a + b); negative results fall instead of rise.',
    evaluationRate: 'tick',
    notes: 'Above roughly 10 Hz the hardware sawtooth becomes distorted (p.16-13); this model stays ideal.',
  }),
  def({
    id: 'ramp_f_a_minus_b',
    label: 'ramp(f=a - b)',
    name: 'Sawtooth LFO (a - b)',
    category: 'ramp-lfo',
    source: P13,
    description: 'Sawtooth at 25 x (a - b) Hz.',
    evaluationRate: 'tick',
  }),
  def({
    id: 'ramp_f_a_plus_b_div_4',
    label: 'ramp(f=(a + b) / 4)',
    name: 'Sawtooth LFO ((a + b)/4)',
    category: 'ramp-lfo',
    source: P13,
    description: 'Sawtooth at 25 x ((a + b) / 4) Hz.',
    evaluationRate: 'tick',
  }),
  def({
    id: 'ramp_f_a_times_b',
    label: 'ramp(f=a * b)',
    name: 'Sawtooth LFO (a * b)',
    category: 'ramp-lfo',
    source: P13,
    description: 'Sawtooth at 25 x (a * b) Hz; direction follows the sign of the product.',
    evaluationRate: 'tick',
  }),
  def({
    id: 'ramp_f_neg_a_times_b',
    label: 'ramp(f=-a * b)',
    name: 'Sawtooth LFO (-a * b)',
    category: 'ramp-lfo',
    source: P13,
    description: 'Sawtooth at 25 x (-a * b) Hz.',
    evaluationRate: 'tick',
  }),
  def({
    id: 'ramp_f_a_times_10_pow_b',
    label: 'ramp(f=a * 10^b)',
    name: 'Sawtooth LFO (a * 10^b)',
    category: 'ramp-lfo',
    source: P13,
    description: 'Sawtooth at 25 x (a * 10^b) Hz.',
    precision: 'approximate',
    notes:
      'p.16-13 states "10 is raised to the power of b", while the standalone a * 10^b equation is a x 10^(2b) / 100. ' +
      'The ramp form is used here so the LFO stays in a usable range.',
    evaluationRate: 'tick',
  }),
  // ------------------------- chaotic LFOs (pp.16-13, 16-14)
  def({
    id: 'a_y_plus_b',
    label: 'a(y + b)',
    name: 'Feedback Sum Scale',
    category: 'chaotic-lfo',
    source: P14,
    description: 'y and b are added, then multiplied by a. Feeds back on itself; can cycle or go chaotic.',
  }),
  def({
    id: 'ay_plus_b',
    label: 'ay + b',
    name: 'Leaky Integrator',
    category: 'chaotic-lfo',
    source: P14,
    description: 'a and y are multiplied and added to b: an exponential smoother when |a| < 1.',
  }),
  def({
    id: 'a_plus_1_y_plus_b',
    label: '(a + 1)y + b',
    name: 'Bipolar Integrator',
    category: 'chaotic-lfo',
    source: P14,
    description: '1 is added to a, multiplied by y, then added to b: unity feedback at a = 0, growing above it.',
  }),
  def({
    id: 'y_plus_a_y_plus_b',
    label: 'y + a(y + b)',
    name: 'Recursive Accumulator',
    category: 'chaotic-lfo',
    source: P14,
    description: 'y and b are added, multiplied by a, and added back onto y.',
  }),
  def({
    id: 'a_abs_y_plus_b',
    label: 'a |y| + b',
    name: 'Rectified Feedback',
    category: 'chaotic-lfo',
    source: P14,
    description: 'The absolute value of y is multiplied by a and added to b.',
  }),

  // ------------------------- sample & track (p.16-14)
  def({
    id: 'sample_b_on_a',
    label: 'Sample b On a',
    name: 'Sample & Hold (rising a)',
    category: 'sample-track',
    source: P14,
    description: 'When a crosses from FALSE to TRUE (above +.5), b is sampled and held as the output.',
  }),
  def({
    id: 'sample_b_on_not_a',
    label: 'Sample b On ~a',
    name: 'Sample & Hold (falling a)',
    category: 'sample-track',
    source: P14,
    description: 'b is sampled and held when a makes a transition from TRUE to FALSE.',
  }),
  def({
    id: 'track_b_while_a',
    label: 'Track b While a',
    name: 'Track & Hold (a true)',
    category: 'sample-track',
    source: P14,
    description: 'While a is TRUE the output follows b exactly; when a goes FALSE the output freezes.',
  }),
  def({
    id: 'track_b_while_not_a',
    label: 'Track b While ~a',
    name: 'Track & Hold (a false)',
    category: 'sample-track',
    source: P14,
    description: 'The output tracks b as long as a is FALSE.',
  }),

  // ------------------------- diode (pp.16-14, 16-15)
  def({
    id: 'diode_a_minus_b',
    label: 'diode (a - b)',
    name: 'Diode',
    category: 'diode',
    source: P15,
    description: 'Subtracts b from a; if the difference is below 0 the output is 0. Limits bipolar signals to unipolar.',
  }),
  def({
    id: 'diode_a_minus_b_plus_05',
    label: 'diode (a - b + .5)',
    name: 'Diode (+.5)',
    category: 'diode',
    source: P15,
    description: 'The same curve shifted up by 1/4 of the range, then negatives mapped to 0.',
  }),
  def({
    id: 'diode_a_minus_b_minus_05',
    label: 'diode (a - b - .5)',
    name: 'Diode (-.5)',
    category: 'diode',
    source: P15,
    description: 'The same curve shifted down by 1/4 of the range, then negatives mapped to 0.',
  }),
  def({
    id: 'diode_a_minus_b_plus_025',
    label: 'diode (a - b + .25)',
    name: 'Diode (+.25)',
    category: 'diode',
    source: P15,
    description: 'The same curve shifted up by 1/8 of the range, then negatives mapped to 0.',
  }),
  def({
    id: 'diode_a_minus_b_minus_025',
    label: 'diode (a - b - .25)',
    name: 'Diode (-.25)',
    category: 'diode',
    source: P15,
    description: 'The same curve shifted down by 1/8 of the range, then negatives mapped to 0.',
  }),
]
