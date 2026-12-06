// src/engine/presets.ts
/**
 * Example patches built only from equations that exist on the hardware.
 *
 * Each preset is a starting point for exploring a documented behaviour:
 *  - "S&H Random" follows the sample & hold example in the guide's programming chapter.
 *  - "Quantized Steps" is the pitch-stepping patch from the Cowell FUNs tutorials
 *    (Quantize b to a with input a around .74).
 *  - "Feedback Oscillator" exercises the recursive equations until they wrap.
 */
import { createSourcesConfig } from './sources'
import type { FunSlotConfig, SourcesConfig } from './types'

export interface Preset {
  id: string
  name: string
  description: string
  slots: FunSlotConfig[]
  sources: SourcesConfig
}

export const PRESETS: Preset[] = [
  {
    id: 'sample-hold',
    name: 'S&H Random',
    description:
      'LFO2 runs as a fast sample & hold; square LFO1 samples it, then a lowpass slews the steps.',
    slots: [
      { id: 'fun1', inputA: 'lfo1', inputB: 'lfo2', equationId: 'sample_b_on_a' },
      { id: 'fun2', inputA: 'manualA', inputB: 'fun1', equationId: 'lowpass_f_a_b' },
      { id: 'fun3', inputA: 'fun2', inputB: 'off', equationId: 'a_plus_b' },
      { id: 'fun4', inputA: 'fun3', inputB: 'off', equationId: 'a_minus_b' },
    ],
    sources: createSourcesConfig({
      manualA: 0.35,
      lfo1: { waveform: 'square', rateHz: 3, bipolar: true, phaseOffset: 0 },
      lfo2: { waveform: 'sampleHold', rateHz: 12, bipolar: true, phaseOffset: 0 },
    }),
  },
  {
    id: 'quantized-steps',
    name: 'Quantized Steps',
    description:
      'Quantize b to a turns the pitch wheel into 12 steps by freezing input a at .74 (Cowell tutorial).',
    slots: [
      { id: 'fun1', inputA: 'manualA', inputB: 'pwheel', equationId: 'quantize_b_to_a' },
      { id: 'fun2', inputA: 'fun1', inputB: 'off', equationId: 'a_plus_b' },
      { id: 'fun3', inputA: 'fun2', inputB: 'off', equationId: 'a_plus_b' },
      { id: 'fun4', inputA: 'fun3', inputB: 'off', equationId: 'a_plus_b' },
    ],
    sources: createSourcesConfig({ manualA: 0.74, controllers: { pwheel: 0.5 } }),
  },
  {
    id: 'feedback-oscillator',
    name: 'Feedback Oscillator',
    description:
      'a(y + b) saturates into a loop, warp8 wraps the overrun and a lowpass smooths it into a tone.',
    slots: [
      { id: 'fun1', inputA: 'manualB', inputB: 'manualA', equationId: 'a_y_plus_b' },
      { id: 'fun2', inputA: 'on', inputB: 'fun1', equationId: 'warp8' },
      { id: 'fun3', inputA: 'manualB', inputB: 'fun2', equationId: 'lowpass_f_a_b' },
      { id: 'fun4', inputA: 'fun3', inputB: 'off', equationId: 'a_plus_b' },
    ],
    sources: createSourcesConfig({ manualA: 0.05, manualB: 0.95 }),
  },
  {
    id: 'wavefolder',
    name: 'Wavefolder',
    description:
      'A ramp LFO is folded by sin(a + b), then slanted by warp2 and smoothed — the classic wavefolder chain.',
    slots: [
      { id: 'fun1', inputA: 'manualA', inputB: 'off', equationId: 'ramp_f_a_plus_b' },
      { id: 'fun2', inputA: 'fun1', inputB: 'off', equationId: 'sin_a_plus_b' },
      { id: 'fun3', inputA: 'manualB', inputB: 'fun2', equationId: 'warp2' },
      { id: 'fun4', inputA: 'manualA', inputB: 'fun3', equationId: 'lowpass_f_a_b' },
    ],
    sources: createSourcesConfig({ manualA: 0.08, manualB: 0.4 }),
  },
  {
    id: 'diode-gate',
    name: 'Diode Gate',
    description:
      'The envelope gates a diode, which gates a sample & hold: only the positive half of the ENV opens the FUN.',
    slots: [
      { id: 'fun1', inputA: 'ampenv', inputB: 'manualA', equationId: 'diode_a_minus_b' },
      { id: 'fun2', inputA: 'fun1', inputB: 'lfo2', equationId: 'sample_b_on_a' },
      { id: 'fun3', inputA: 'manualB', inputB: 'fun2', equationId: 'lowpass_f_a_b' },
      { id: 'fun4', inputA: 'fun3', inputB: 'off', equationId: 'a_plus_b' },
    ],
    sources: createSourcesConfig({
      manualA: 0.2,
      manualB: 0.5,
      gate: false,
      lfo2: { waveform: 'sampleHold', rateHz: 8, bipolar: true, phaseOffset: 0 },
      env: { attackSec: 0.05, decaySec: 0.3, sustainLevel: 0.5, releaseSec: 0.6, bipolar: false },
    }),
  },
]

export const PRESET_MAP = new Map<string, Preset>(PRESETS.map((preset) => [preset.id, preset]))

/** Id used once the user edits anything. */
export const CUSTOM_PRESET_ID = 'custom'
