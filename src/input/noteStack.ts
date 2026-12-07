// src/input/noteStack.ts
/**
 * Monophonic note tracking with last-note priority.
 *
 * The engine is a single-note model (one gate, one velocity, one envelope), so a stack of
 * held keys is reduced to the most recently pressed one. Releasing the newest note falls
 * back to whatever is still held, which is what a mono synth does.
 *
 * Pure - the state object is mutated in place and returned, like the engine's source state.
 */
import { clampUnit } from '../engine/math'
import { clampNote } from './notes'

/** What the rest of the app sees: is anything sounding, which note, how hard. */
export interface NoteState {
  active: boolean
  /** Sounding MIDI note, or the neutral `C4` when nothing is held. */
  note: number
  /** 0..+1, matching the engine's velocity source. */
  velocity: number
}

export interface HeldNote {
  note: number
  velocity: number
}

export interface NoteInputState {
  /** Keys currently down, in press order; the last entry sounds. */
  held: HeldNote[]
}

const NEUTRAL_NOTE = 60

export function createNoteInputState(): NoteInputState {
  return { held: [] }
}

/** The "nothing held" state: also the initial value of the React hook. */
export function idleNote(): NoteState {
  return { active: false, note: NEUTRAL_NOTE, velocity: 0 }
}

export function currentNote(state: NoteInputState): NoteState {
  const sounding = state.held[state.held.length - 1]
  if (!sounding) return idleNote()
  return { active: true, note: sounding.note, velocity: sounding.velocity }
}

/**
 * Press a note. A repeat of an already-held note replaces it (and re-triggers the envelope),
 * matching a retriggered key or a doubled MIDI note-on.
 */
export function pressNote(state: NoteInputState, note: number, velocity = 1): NoteInputState {
  const safeNote = clampNote(note)
  const index = state.held.findIndex((held) => held.note === safeNote)
  if (index !== -1) state.held.splice(index, 1)
  state.held.push({ note: safeNote, velocity: clampUnit(velocity) })
  return state
}

/** Release a note; releasing one that is not held is a no-op (out-of-order note-off). */
export function releaseNote(state: NoteInputState, note: number): NoteInputState {
  const safeNote = clampNote(note)
  const index = state.held.findIndex((held) => held.note === safeNote)
  if (index !== -1) state.held.splice(index, 1)
  return state
}

/** Drop everything - used on blur, on tab hide and when the input is switched off. */
export function releaseAllNotes(state: NoteInputState): NoteInputState {
  state.held.length = 0
  return state
}
