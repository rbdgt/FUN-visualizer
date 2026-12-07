// src/audio/mapping.ts
/**
 * Pure mappings from FUN control values to Web Audio parameters.
 *
 * No DOM or Web Audio imports here: `preview.ts` owns the audio graph and this module
 * stays runnable in Node, so the mappings can be unit tested like the engine maths.
 *
 * This is an audition bench, not a V.A.S.T. reconstruction: the chosen FUN output drives
 * ONE destination at a time, through one `drive` amount. That answers "what does this FUN
 * sound like when it drives this?" without asking the listener to unpick several routes.
 *
 *  - LEVEL: `drive` blends between a steady `level` (0) and the unipolar view of the
 *    signal, `level * (y + 1) / 2` (1).
 *  - PITCH: `y` becomes a detune offset of up to `PITCH_TRACK_MAX_CENTS` either way.
 *  - CUTOFF: `y` shifts a lowpass/highpass/bandpass corner by up to 4 octaves either way.
 *
 * Whichever destination is inactive is parked at its base value, so switching destination
 * is instant and never leaves a stale modulation behind.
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

/** The single parameter the FUN output drives. */
export type PreviewDestination = 'level' | 'pitch' | 'cutoff'

export const PREVIEW_DESTINATIONS: { id: PreviewDestination; label: string }[] = [
  { id: 'level', label: 'Level (amplitude)' },
  { id: 'pitch', label: 'Pitch (detune)' },
  { id: 'cutoff', label: 'Filter cutoff' },
]

export type PreviewFilterType = 'lowpass' | 'highpass' | 'bandpass'

export const PREVIEW_FILTERS: { id: PreviewFilterType; label: string }[] = [
  { id: 'lowpass', label: 'Lowpass' },
  { id: 'highpass', label: 'Highpass' },
  { id: 'bandpass', label: 'Bandpass' },
]

/** Slots offered as the preview's driver, in hardware evaluation order. */
export const PREVIEW_SLOTS: FunSlotId[] = ['fun1', 'fun2', 'fun3', 'fun4']

export const FREQUENCY_MIN = 40
export const FREQUENCY_MAX = 2000
/**
 * Concert A: the reference the pitch destination detunes around, so a `y` of 0 sounds the
 * pitch you would actually tune to. Also offered as a one-click reset on the Carrier slider.
 */
export const DEFAULT_CARRIER_HZ = 440
export const LEVEL_MIN = 0
export const LEVEL_MAX = 1
export const DRIVE_MIN = 0
export const DRIVE_MAX = 1
export const CUTOFF_MIN = 40
export const CUTOFF_MAX = 12000
export const Q_MIN = 0.5
export const Q_MAX = 8

/** Tracking ceiling at `drive = 1`: one octave each way. */
export const PITCH_TRACK_MAX_CENTS = 1200
/** Tracking ceiling at `drive = 1`: four octaves each way. */
export const CUTOFF_TRACK_MAX_OCTAVES = 4
/** Absolute limit for the filter corner after tracking, well inside Nyquist. */
export const CUTOFF_FLOOR_HZ = 20
export const CUTOFF_CEIL_HZ = 20000
/** Sane bounds for a carrier that follows a played note (C-2 .. G9 by MIDI). */
export const CARRIER_FLOOR_HZ = 8
export const CARRIER_CEIL_HZ = 20000

export interface AudioPreviewSettings {
  waveform: PreviewWaveform
  /** Slot whose latched output (`y`) drives the preview. */
  slotId: FunSlotId
  /** The one parameter the FUN drives. */
  destination: PreviewDestination
  /**
   * How hard the FUN drives it, 0..1. 0 leaves the destination at its base value; 1 is the
   * full per-destination range (`PITCH_TRACK_MAX_CENTS` / `CUTOFF_TRACK_MAX_OCTAVES`).
   */
  drive: number
  /**
   * Master level, 0..1 — the loudness ceiling. When the destination is level, the signal
   * scales this; otherwise it is the steady gain.
   */
  level: number
  /** Carrier frequency in Hz before pitch tracking. A440 by default. */
  frequencyHz: number
  /**
   * Follow the note being played (when note input is on) instead of the Carrier slider, so
   * the preview sounds the pitch actually pressed. Falls back to `frequencyHz` when nothing
   * is held.
   */
  followNote: boolean
  /** Filter shape used when the destination is the cutoff. */
  filterType: PreviewFilterType
  /** Filter corner before tracking, in Hz. */
  filterCutoffHz: number
  /** Filter resonance. Static: the FUN drives the corner, not Q. */
  filterQ: number
}

export const DEFAULT_AUDIO_PREVIEW_SETTINGS: AudioPreviewSettings = {
  waveform: 'sine',
  slotId: 'fun1',
  destination: 'level',
  drive: DRIVE_MAX,
  level: 0.35,
  frequencyHz: DEFAULT_CARRIER_HZ,
  followNote: true,
  filterType: 'lowpass',
  filterCutoffHz: 1200,
  filterQ: 0.9,
}

/**
 * Smoothing time constant for `setTargetAtTime`. Shorter than the 20 ms FUN latch, so a
 * latched step still reads as a step but no parameter change clicks.
 */
export const SMOOTHING_TAU_SEC = 0.012

/**
 * Time constant for note-driven carrier changes. A played note should sound its pitch
 * immediately, so this is short enough to read as an instant change and long enough not to
 * click. Slider moves keep the slower, smoother `SMOOTHING_TAU_SEC`.
 */
export const NOTE_TAU_SEC = 0.002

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

export function clampCutoff(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_PREVIEW_SETTINGS.filterCutoffHz
  if (value < CUTOFF_MIN) return CUTOFF_MIN
  if (value > CUTOFF_MAX) return CUTOFF_MAX
  return value
}

export function clampQ(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_PREVIEW_SETTINGS.filterQ
  if (value < Q_MIN) return Q_MIN
  if (value > Q_MAX) return Q_MAX
  return value
}

export function clampDrive(value: number): number {
  if (!Number.isFinite(value)) return DRIVE_MIN
  if (value < DRIVE_MIN) return DRIVE_MIN
  if (value > DRIVE_MAX) return DRIVE_MAX
  return value
}

export function clampDestination(value: unknown): PreviewDestination {
  const match = PREVIEW_DESTINATIONS.find((destination) => destination.id === value)
  return match ? match.id : DEFAULT_AUDIO_PREVIEW_SETTINGS.destination
}

export function clampFilterType(value: unknown): PreviewFilterType {
  const match = PREVIEW_FILTERS.find((filter) => filter.id === value)
  return match ? match.id : DEFAULT_AUDIO_PREVIEW_SETTINGS.filterType
}

/**
 * Master gain for a control value: `level * (1 - drive + drive * (y + 1) / 2)`.
 *
 * `drive = 0` holds the level steady; `drive = 1` is the unipolar view of the signal, where
 * `y = -1` is silence and `y = +1` is the full level. `NaN`/`Infinity` collapse through
 * {@link clampBipolar} instead of poisoning the gain.
 */
export function levelGainFor(y: number, level: number, drive: number): number {
  const amount = clampDrive(drive)
  const unipolar = (clampBipolar(y) - FUN_MIN) / (FUN_MAX - FUN_MIN)
  return clampUnit(clampLevel(level) * (1 - amount + amount * unipolar))
}

/** Gain the graph should run at: the level tracks `y` only while level is the destination. */
export function gainFor(settings: AudioPreviewSettings, y: number): number {
  if (settings.destination !== 'level') return clampLevel(settings.level)
  return levelGainFor(y, settings.level, settings.drive)
}

/** Detune in cents for a control value: `y * drive * 1200`, symmetric around 0. */
export function detuneFor(y: number, drive: number): number {
  return clampBipolar(y) * clampDrive(drive) * PITCH_TRACK_MAX_CENTS
}

/** Clamp a note-derived carrier (a held key) into a sane audio range. */
export function clampCarrier(hz: number): number {
  if (!Number.isFinite(hz)) return DEFAULT_CARRIER_HZ
  if (hz < CARRIER_FLOOR_HZ) return CARRIER_FLOOR_HZ
  if (hz > CARRIER_CEIL_HZ) return CARRIER_CEIL_HZ
  return hz
}

/**
 * Carrier the oscillator should run at: a held note wins over the Carrier slider, so the
 * preview sounds the pitch that was pressed; without one it is the slider value.
 */
export function carrierFor(settings: AudioPreviewSettings, overrideHz: number | null): number {
  if (overrideHz === null) return clampFrequency(settings.frequencyHz)
  return clampCarrier(overrideHz)
}

/**
 * Frequency to show in the panel: the effective carrier after note-following and pitch
 * tracking. `overrideHz` is the held note's frequency, or null when nothing is held.
 */
export function resolvedFrequency(
  settings: AudioPreviewSettings,
  y: number,
  overrideHz: number | null,
): number {
  const base = carrierFor(settings, overrideHz)
  if (settings.destination !== 'pitch') return base
  return base * Math.pow(2, detuneFor(y, settings.drive) / 1200)
}

/** Carrier frequency for the readout with no note held: it detunes only for pitch. */
export function frequencyFor(settings: AudioPreviewSettings, y: number): number {
  return resolvedFrequency(settings, y, null)
}

/**
 * Filter corner for a control value: `base * 2 ^ (y * drive * 4 octaves)`, kept between
 * 20 Hz and 20 kHz so a wide drive can never fold the biquad back down the spectrum.
 */
export function cutoffFor(baseHz: number, y: number, drive: number): number {
  const base = clampCutoff(baseHz)
  const octaves = clampBipolar(y) * clampDrive(drive) * CUTOFF_TRACK_MAX_OCTAVES
  const tracked = base * Math.pow(2, octaves)
  if (!Number.isFinite(tracked)) return base
  return Math.min(CUTOFF_CEIL_HZ, Math.max(CUTOFF_FLOOR_HZ, tracked))
}

/** Turn anything (stored session, imported JSON, undefined) into legal settings. */
export function clampSettings(raw: unknown): AudioPreviewSettings {
  const source = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const number = (key: string, fallback: number) => {
    const value = source[key]
    return typeof value === 'number' ? value : fallback
  }
  return {
    waveform: clampWaveform(source.waveform),
    slotId: clampSlot(source.slotId),
    destination: clampDestination(source.destination),
    drive: clampDrive(number('drive', DEFAULT_AUDIO_PREVIEW_SETTINGS.drive)),
    level: clampLevel(number('level', DEFAULT_AUDIO_PREVIEW_SETTINGS.level)),
    frequencyHz: clampFrequency(
      number('frequencyHz', DEFAULT_AUDIO_PREVIEW_SETTINGS.frequencyHz),
    ),
    followNote:
      typeof source.followNote === 'boolean'
        ? source.followNote
        : DEFAULT_AUDIO_PREVIEW_SETTINGS.followNote,
    filterType: clampFilterType(source.filterType),
    filterCutoffHz: clampCutoff(
      number('filterCutoffHz', DEFAULT_AUDIO_PREVIEW_SETTINGS.filterCutoffHz),
    ),
    filterQ: clampQ(number('filterQ', DEFAULT_AUDIO_PREVIEW_SETTINGS.filterQ)),
  }
}
