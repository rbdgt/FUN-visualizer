// src/input/focus.ts
/**
 * Where do keystrokes belong?
 *
 * Note input listens on `window`, so it has to decide whether a key belongs to the page (play
 * a note) or to a focused field (type into it). The first version of this rule skipped *any*
 * form control, which meant that clicking the "Computer keys" checkbox - or a trace toggle,
 * or a slider - silently killed the keyboard until you clicked a neutral spot.
 *
 * The rule is now narrow: only text-entry targets swallow keystrokes. Checkboxes, ranges,
 * colour pickers and buttons hold focus harmlessly, so notes keep playing.
 *
 * Pure and structurally typed, so the whole matrix is unit tested without a DOM.
 */

export interface FocusTargetLike {
  tagName?: string
  /** `input` type; absent means "text", which is what the browser assumes too. */
  type?: string
  isContentEditable?: boolean
}

const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'tel',
  'url',
  'email',
  'password',
  'number',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
])

/** True only for targets where a keystroke is text the user is typing. */
export function isTextEntryTarget(target: FocusTargetLike | null | undefined): boolean {
  if (!target) return false
  if (target.isContentEditable) return true
  const tag = (target.tagName ?? '').toUpperCase()
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (tag !== 'INPUT') return false
  return TEXT_INPUT_TYPES.has((target.type ?? 'text').toLowerCase())
}
