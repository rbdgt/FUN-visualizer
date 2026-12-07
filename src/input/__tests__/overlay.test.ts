import { describe, expect, it } from 'vitest'
import { createSourcesConfig } from '../../engine/sources'
import { createNoteInputState, currentNote, pressNote } from '../noteStack'
import { applyNoteInput } from '../overlay'

describe('note overlay', () => {
  it('returns the patch untouched when nothing is held', () => {
    const sources = createSourcesConfig({ gate: true, velocity: 0.4 })
    const untouched = applyNoteInput(sources, { active: false, note: 60, velocity: 0 })
    // Same reference: a latched manual gate must keep working, and nothing is re-created.
    expect(untouched).toBe(sources)
    expect(untouched.gate).toBe(true)
    expect(untouched.velocity).toBe(0.4)
  })

  it('opens the gate and takes the note velocity while a note is held', () => {
    const sources = createSourcesConfig({ gate: false, velocity: 1 })
    const state = createNoteInputState()
    pressNote(state, 60, 0.5)

    const effective = applyNoteInput(sources, currentNote(state))
    expect(effective).not.toBe(sources)
    expect(effective.gate).toBe(true)
    expect(effective.velocity).toBeCloseTo(0.5, 6)
    // Everything else is carried over verbatim.
    expect(effective.env).toEqual(sources.env)
    expect(effective.lfo1).toEqual(sources.lfo1)
    // The patch object itself is never mutated.
    expect(sources.gate).toBe(false)
    expect(sources.velocity).toBe(1)
  })

  it('clamps a hostile velocity', () => {
    const sources = createSourcesConfig()
    const effective = applyNoteInput(sources, { active: true, note: 60, velocity: 7 })
    expect(effective.velocity).toBe(1)
    const negative = applyNoteInput(sources, { active: true, note: 60, velocity: -2 })
    expect(negative.velocity).toBe(0)
  })
})
