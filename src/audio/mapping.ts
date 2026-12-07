// src/audio/mapping.ts
/**
 * Pure mappings from FUN control values to Web Audio parameters.
 *
 * No DOM or Web Audio imports here: `preview.ts` owns the audio graph and this module
 * stays runnable in Node, so the mappings can be unit tested like the engine maths.
 *
 * Sonification model (deliberately simple and documented):
 *  - LEVEL follows the control signal's unipolar view, `(y + 1) / 2`. A control value of
 *    -1 is silence, 0 is half level, +1 is full level - the same way a bipolar source is
 *    mapped to a gain on the instrument.
 *  - PITCH tracks `y` as a detune offset in cents, so the sign of the signal is audible.
 *    Depth 0 (the default) leaves the carrier at a steady pitch.
 */
import { FUN_MAX, FUN_MIN, clampBipolar, clampUnit } from '../engine/math'
import type { FunSlotId } from '../engine/types'

export type PreviewWaveform = 'sine' | 'triangle' | 'sawtooth' | 'square'

export const PREVIEW_WAVEFORMS: { id: PreviewWaveform; label: string }[] = [
  { id: 'sine', label: 'Sine' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'sawtooth', label: 'Saw' },
  { id: 'square', label: 'Square' },
]

/** Slots offered as the preview's driver, in hardware evaluation order. */
export const PREVIEW_SLOTS: FunSlotId[] = ['fun1', 'fun2', 'fun3', 'fun4']

export const FREQUENCY_MIN = 40
export const FREQUENCY_MAX = 2000
export const LEVEL_MIN = 0
export const LEVEL_MAX = 1
export const DEPTH_MIN = 0
export const DEPTH_MAX = 1200

export interface AudioPreviewSettings {
  waveform: PreviewWaveform
  /** Slot whose latched output (`y`) drives the preview. */
  slotId: FunSlotId
  /**
   * Master level, 0..1. The preview starts muted and opens at 0.35 when switched on; the
   * signal can only scale that down, so `level` is the ceiling of what you hear.
   */
  level: number
  /** Carrier frequency in Hz before pitch tracking. */
  frequencyHz: number
  /** Detune depth in cents at `y = +-1`. 0 disables pitch tracking. */
  depthCents: number
}

export const DEFAULT_AUDIO_PREVIEW_SETTINGS: AudioPreviewSettings = {
  waveform: 'sine',
  slotId: 'fun1',
  level: 0.35,
  frequencyHz: 220,
  depthCents: 0,
}

/**
 * Smoothing time constant for `setTargetAtTime`. Shorter than the 20 ms FUN latch, so a
 * latched step still reads as a step but no parameter change clicks.
 */
export const SMOOTHING_TAU_SEC = 0.012

/** Slower ramp used when muting, so switching the preview off never pops. */
export const MUTE_TAU_SEC = 0.03

export function clampWaveform(value: unknown): PreviewWaveform {
  const match = PREVIEW_WAVEFORMS.find((waveform) => waveform.id === value)
  return match ? match.id : DEFAULT_AUDIO_PREVIEW_SETTINGS.waveform
}

export function clampSlot(value: unknown): FunSlotId {
  const match = PREVIEW_SLOTS.find((slotId) => slotId === value)
  return match ?? DEFAULT_AUDIO_PREVIEW_SETTINGS.slotId
}

export function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return LEVEL_MIN
  return clampUnit(value)
}

export function clampFrequency(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_PREVIEW_SETTINGS.frequencyHz
  if (value < FREQUENCY_MIN) return FREQUENCY_MIN
  if (value > FREQUENCY_MAX) return FREQUENCY_MAX
  return value
}

export function clampDepth(value: number): number {
  if (!Number.isFinite(value)) return DEPTH_MIN
  if (value < DEPTH_MIN) return DEPTH_MIN
  if (value > DEPTH_MAX) return DEPTH_MAX
  return value
}

/**
 * Master gain for a control value: `level * (y + 1) / 2`, always inside 0..1.
 * `NaN`/`Infinity` collapse through {@link clampBipolar} instead of poisoning the gain.
 */
export function amplitudeFor(y: number, level: number): number {
  const safeY = clampBipolar(y)
  return clampUnit(clampLevel(level) * ((safeY - FUN_MIN) / (FUN_MAX - FUN_MIN)))
}

/** Detune in cents for a control value: `-depth .. +depth`, symmetric around 0. */
export function detuneFor(y: number, depthCents: number): number {
  const depth = clampDepth(depthCents)
  return clampBipolar(y) * depth
}

/** Resulting carrier frequency, for the panel's readout. */
export function frequencyFor(settings: AudioPreviewSettings, y: number): number {
  const base = clampFrequency(settings.frequencyHz)
  const detune = detuneFor(y, settings.depthCents)
  return base * Math.pow(2, detune / 1200)
}

/** Turn anything (stored session, imported JSON, undefined) into legal settings. */
export function clampSettings(raw: unknown): AudioPreviewSettings {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const level = typeof source.level === 'number' ? source.level : DEFAULT_AUDIO_PREVIEW_SETTINGS.level
  const frequency =
    typeof source.frequencyHz === 'number'
      ? source.frequencyHz
      : DEFAULT_AUDIO_PREVIEW_SETTINGS.frequencyHz
  const depth =
    typeof source.depthCents === 'number'
      ? source.depthCents
      : DEFAULT_AUDIO_PREVIEW_SETTINGS.depthCents
  return {
    waveform: clampWaveform(source.waveform),
    slotId: clampSlot(source.slotId),
    level: clampLevel(level),
    frequencyHz: clampFrequency(frequency),
    depthCents: clampDepth(depth),
  }
}
