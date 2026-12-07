// src/input/notes.ts
/**
 * MIDI note helpers: names, frequencies and velocity scaling.
 *
 * Pure maths - no DOM, no React, no Web MIDI - so it runs in Node and can be tested like the
 * engine. Values are clamped to the MIDI range (0..127) rather than trusted, because they
 * arrive from keyboards, MIDI devices and (eventually) imported data.
 */

export const NOTE_MIN = 0
export const NOTE_MAX = 127

/** A4 = 69 = 440 Hz, per MIDI's equal-tempered convention. */
export const A4_NOTE = 69
export const A4_HZ = 440

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export function clampNote(note: number): number {
  if (!Number.isFinite(note)) return A4_NOTE
  const rounded = Math.round(note)
  if (rounded < NOTE_MIN) return NOTE_MIN
  if (rounded > NOTE_MAX) return NOTE_MAX
  return rounded
}

/** `60 -> "C4"`, `69 -> "A4"`, `61 -> "C#4"`. */
export function noteName(note: number): string {
  const safe = clampNote(note)
  const name = NOTE_NAMES[safe % 12] ?? 'C'
  const octave = Math.floor(safe / 12) - 1
  return `${name}${octave}`
}

/** Equal-tempered frequency: `69 -> 440 Hz`, `81 -> 880 Hz`, `60 -> 261.63 Hz`. */
export function noteToFrequency(note: number): number {
  const semitones = clampNote(note) - A4_NOTE
  return A4_HZ * Math.pow(2, semitones / 12)
}

/** MIDI velocity 1..127 becomes the engine's 0..+1 control value (127 = +1.000). */
export function velocityToUnit(velocity: number): number {
  if (!Number.isFinite(velocity)) return 0
  if (velocity <= 0) return 0
  if (velocity >= 127) return 1
  return velocity / 127
}

/** Inverse of {@link velocityToUnit}, for readouts: `0.787 -> 100`. */
export function unitToVelocity(value: number): number {
  if (!Number.isFinite(value)) return 0
  if (value <= 0) return 0
  if (value >= 1) return 127
  return Math.round(value * 127)
}
