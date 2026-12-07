// src/input/keyMap.ts
/**
 * Physical computer-keyboard layout for note input.
 *
 * Keys are matched by `event.code` (physical position), not `event.key`, so the piano shape
 * survives AZERTY/Dvorak without a layout table - the same reason tracker software does it.
 * The home row is the white keys, the row above it holds the black ones:
 *
 *   W E   T Y U   O P      black
 *  A S D F G H J K L ; '   white   (K..' continues into the next octave)
 *
 * `Z` and `X` shift the octave; Space stays the freeze shortcut and is deliberately unused.
 */
import { clampNote } from './notes'

/** Semitones above the octave's C, keyed by `KeyboardEvent.code`. */
export const KEY_SEMITONES: Record<string, number> = {
  KeyA: 0,
  KeyW: 1,
  KeyS: 2,
  KeyE: 3,
  KeyD: 4,
  KeyF: 5,
  KeyT: 6,
  KeyG: 7,
  KeyY: 8,
  KeyH: 9,
  KeyU: 10,
  KeyJ: 11,
  KeyK: 12,
  KeyO: 13,
  KeyL: 14,
  KeyP: 15,
  Semicolon: 16,
  Quote: 17,
}

/** The C the leftmost white key lands on with no octave shift: C3. */
export const KEY_BASE_NOTE = 48

export const OCTAVE_MIN = -2
export const OCTAVE_MAX = 2

export const OCTAVE_DOWN_CODE = 'KeyZ'
export const OCTAVE_UP_CODE = 'KeyX'

export function clampOctave(octave: number): number {
  if (!Number.isFinite(octave)) return 0
  const rounded = Math.round(octave)
  if (rounded < OCTAVE_MIN) return OCTAVE_MIN
  if (rounded > OCTAVE_MAX) return OCTAVE_MAX
  return rounded
}

/** Semitone offset for a key, or `null` when the key is not part of the note layout. */
export function keySemitone(code: string): number | null {
  const semitone = KEY_SEMITONES[code]
  return semitone === undefined ? null : semitone
}

/** MIDI note for a key at a given octave shift, or `null` for a non-note key. */
export function keyNote(code: string, octave = 0): number | null {
  const semitone = keySemitone(code)
  if (semitone === null) return null
  return clampNote(KEY_BASE_NOTE + semitone + 12 * clampOctave(octave))
}

/** Lowest and highest note the layout can currently reach, for the panel's readout. */
export function keyRange(octave = 0): { low: number; high: number } {
  const base = clampNote(KEY_BASE_NOTE + 12 * clampOctave(octave))
  return { low: base, high: clampNote(base + 17) }
}
