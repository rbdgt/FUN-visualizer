// src/input/overlay.ts
/**
 * Note input as an overlay on the patch, not a mutation of it.
 *
 * `SourcesConfig` is the saved patch: writing a keystroke's gate or velocity into it would
 * mark the patch "Custom", push the value into `localStorage` and into exported JSON, and
 * fight the velocity slider. Instead the engine is handed a derived copy while a note is
 * held, and the patch keeps the user's values underneath.
 */
import { clampUnit } from '../engine/math'
import type { SourcesConfig } from '../engine/types'
import type { NoteState } from './noteStack'

/**
 * Effective source configuration for one engine tick.
 *
 * With nothing held the patch is returned untouched (so a latched manual gate keeps
 * working); with a note held the gate opens and the velocity source follows that note.
 */
export function applyNoteInput(sources: SourcesConfig, note: NoteState): SourcesConfig {
  if (!note.active) return sources
  return { ...sources, gate: true, velocity: clampUnit(note.velocity) }
}
