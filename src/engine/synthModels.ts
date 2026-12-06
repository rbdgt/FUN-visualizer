// src/engine/synthModels.ts
import type { SynthModelId, SourceDefinition } from './types'

/**
 * The instruments whose FUN behaviour we care about, and how well documented each
 * equation set is. Nothing is claimed as "documented" unless a manual page was read.
 */
export interface SynthModel {
  id: SynthModelId
  name: string
  /** Number of FUN slots per layer, when confirmed. */
  funSlots: number | null
  /** documented: full equation list transcribed. partial: some evidence. unknown: not yet sourced. */
  funSetStatus: 'documented' | 'partial' | 'unknown'
  source?: string
  notes: string
}

export const SYNTH_MODELS: SynthModel[] = [
  {
    id: 'k2000',
    name: 'K2000',
    funSlots: 4,
    funSetStatus: 'partial',
    source: 'K2000 manual p.16-7 referenced by the Cowell FUNs tutorials (RESOURCES/FUNs_part*.pdf)',
    notes:
      'Same FUN page layout and equation names ("Quantize b to a", "|a+b|") as the K2500. ' +
      'The full K2000 list has not been transcribed yet - treat K2500 entries as shared until proven otherwise.',
  },
  {
    id: 'k2500',
    name: 'K2500',
    funSlots: 4,
    funSetStatus: 'documented',
    source: 'K25 Performance Guide ch.16 (FUNS), pp.16-2 .. 16-16',
    notes: 'All 49 equations in this registry were transcribed from this manual.',
  },
  {
    id: 'k2600',
    name: 'K2600',
    funSlots: null,
    funSetStatus: 'unknown',
    notes: 'No manual sourced yet. Assumed to extend the K2500 set; unverified.',
  },
  {
    id: 'k2661',
    name: 'K2661',
    funSlots: null,
    funSetStatus: 'unknown',
    notes: 'No manual sourced yet.',
  },
  {
    id: 'k2700',
    name: 'K2700',
    funSlots: null,
    funSetStatus: 'unknown',
    notes:
      'Musician\'s Guide Rev 4 is available from kurzweil.com/product/k2700 as PDF and ePub. ' +
      'Not yet transcribed; the desktop SoundEditor FUN dropdown would enumerate the exact set.',
  },
  {
    id: 'k20xx',
    name: 'K2061 / K2088',
    funSlots: null,
    funSetStatus: 'unknown',
    notes:
      'K20 Series Musician\'s Guide Rev 004b available from kurzweil.com/product/k2088 (PDF + ePub). ' +
      'Not yet transcribed.',
  },
  {
    id: 'pc3',
    name: 'PC3 / PC3K',
    funSlots: null,
    funSetStatus: 'unknown',
    notes: 'User is still looking for an accurate PC3 source.',
  },
  {
    id: 'pc4',
    name: 'PC4',
    funSlots: null,
    funSetStatus: 'unknown',
    notes: 'No manual sourced yet.',
  },
  {
    id: 'forte',
    name: 'Forte',
    funSlots: null,
    funSetStatus: 'unknown',
    notes: 'No manual sourced yet.',
  },
]

export const SYNTH_MODEL_MAP = new Map<SynthModelId, SynthModel>(
  SYNTH_MODELS.map((model) => [model.id, model]),
)

/** Default target instrument for the UI. */
export const DEFAULT_MODEL: SynthModelId = 'k2500'

/**
 * Input sources exposed by the visualizer, mirroring the hardware's control-source list.
 * Polarity matters: `Quantize b to a` counts steps differently for bipolar vs unipolar b.
 */
export const SIGNAL_SOURCES: SourceDefinition[] = [
  { id: 'off', label: 'OFF', polarity: 'unipolar', description: 'Constant 0.' },
  { id: 'on', label: 'ON', polarity: 'unipolar', description: 'Constant +1.' },
  {
    id: 'velocity',
    label: 'Velocity',
    polarity: 'unipolar',
    description: 'Note-on velocity, 0..+1, set by the gate control (MIDI 127 = +1.000).',
  },
  { id: 'manualA', label: 'Slider A', polarity: 'bipolar', description: 'Manual bipolar slider, -1..+1.' },
  { id: 'manualB', label: 'Slider B', polarity: 'bipolar', description: 'Manual bipolar slider, -1..+1.' },
  { id: 'mwheel', label: 'MWheel', polarity: 'unipolar', description: 'Mod wheel, 0..+1.' },
  { id: 'pwheel', label: 'PWheel', polarity: 'bipolar', description: 'Pitch wheel, -1..+1.' },
  { id: 'mpress', label: 'MPress', polarity: 'unipolar', description: 'Mono pressure, 0..+1.' },
  { id: 'data', label: 'Data', polarity: 'unipolar', description: 'Data slider, 0..+1.' },
  { id: 'foot', label: 'Foot', polarity: 'unipolar', description: 'Foot pedal, 0..+1.' },
  { id: 'lfo1', label: 'LFO1', polarity: 'bipolar', description: 'Virtual LFO 1.' },
  { id: 'lfo2', label: 'LFO2', polarity: 'bipolar', description: 'Virtual LFO 2.' },
  { id: 'gphas1', label: 'GPhas1', polarity: 'bipolar', description: 'Tempo-synced sawtooth phase, -1..+1.' },
  { id: 'env2', label: 'ENV2', polarity: 'bipolar', description: 'Assignable envelope 2.' },
  { id: 'env3', label: 'ENV3', polarity: 'bipolar', description: 'Assignable envelope 3.' },
  { id: 'ampenv', label: 'AMPENV', polarity: 'unipolar', description: 'Amplitude envelope, 0..+1.' },
  { id: 'fun1', label: 'FUN1', polarity: 'bipolar', description: 'Output of FUN 1.' },
  { id: 'fun2', label: 'FUN2', polarity: 'bipolar', description: 'Output of FUN 2.' },
  { id: 'fun3', label: 'FUN3', polarity: 'bipolar', description: 'Output of FUN 3.' },
  { id: 'fun4', label: 'FUN4', polarity: 'bipolar', description: 'Output of FUN 4.' },
]

export const SIGNAL_SOURCE_MAP = new Map<string, SourceDefinition>(
  SIGNAL_SOURCES.map((source) => [source.id, source]),
)

export function sourcePolarity(id: string): 'bipolar' | 'unipolar' {
  return SIGNAL_SOURCE_MAP.get(id)?.polarity ?? 'bipolar'
}
