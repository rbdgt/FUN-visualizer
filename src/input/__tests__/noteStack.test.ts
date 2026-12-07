import { describe, expect, it } from 'vitest'
import {
  createNoteInputState,
  currentNote,
  pressNote,
  releaseAllNotes,
  releaseNote,
} from '../noteStack'

describe('note stack', () => {
  it('is silent until a note is pressed', () => {
    const state = createNoteInputState()
    expect(currentNote(state)).toEqual({ active: false, note: 60, velocity: 0 })
  })

  it('sounds the most recent note and falls back when it is released', () => {
    const state = createNoteInputState()
    pressNote(state, 60, 0.8)
    expect(currentNote(state)).toMatchObject({ active: true, note: 60, velocity: 0.8 })

    pressNote(state, 64, 0.4)
    // Last-note priority: the newer key wins, with its own velocity.
    expect(currentNote(state)).toMatchObject({ active: true, note: 64, velocity: 0.4 })

    releaseNote(state, 64)
    expect(currentNote(state)).toMatchObject({ active: true, note: 60, velocity: 0.8 })

    releaseNote(state, 60)
    expect(currentNote(state).active).toBe(false)
  })

  it('re-triggers a note that is already held', () => {
    const state = createNoteInputState()
    pressNote(state, 60, 0.2)
    pressNote(state, 60, 0.9)
    expect(state.held).toHaveLength(1)
    expect(currentNote(state).velocity).toBeCloseTo(0.9, 6)
  })

  it('ignores a release for a note that is not held', () => {
    const state = createNoteInputState()
    pressNote(state, 60)
    releaseNote(state, 67)
    expect(currentNote(state)).toMatchObject({ active: true, note: 60 })
  })

  it('releases everything at once', () => {
    const state = createNoteInputState()
    pressNote(state, 60)
    pressNote(state, 64)
    pressNote(state, 67)
    releaseAllNotes(state)
    expect(state.held).toHaveLength(0)
    expect(currentNote(state).active).toBe(false)
  })

  it('sanitises note numbers and velocities', () => {
    const state = createNoteInputState()
    pressNote(state, 300, 5)
    expect(currentNote(state)).toMatchObject({ active: true, note: 127, velocity: 1 })
    pressNote(state, -40, Number.NaN)
    expect(currentNote(state)).toMatchObject({ active: true, note: 0, velocity: 0 })
  })
})
