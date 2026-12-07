import { describe, expect, it } from 'vitest'
import {
  KEY_BASE_NOTE,
  OCTAVE_MAX,
  OCTAVE_MIN,
  clampOctave,
  keyNote,
  keyRange,
  keySemitone,
} from '../keyMap'
import { noteName } from '../notes'

describe('computer keyboard map', () => {
  it('lays the home row out as white keys and the row above as black keys', () => {
    expect(keySemitone('KeyA')).toBe(0)
    expect(keySemitone('KeyW')).toBe(1)
    expect(keySemitone('KeyS')).toBe(2)
    expect(keySemitone('KeyJ')).toBe(11)
    // K..' continue into the next octave.
    expect(keySemitone('KeyK')).toBe(12)
    expect(keySemitone('Quote')).toBe(17)
  })

  it('ignores keys that are not part of the layout', () => {
    expect(keySemitone('KeyQ')).toBeNull()
    expect(keyNote('Space')).toBeNull()
    expect(keyNote('Digit1')).toBeNull()
  })

  it('maps keys to notes relative to C3', () => {
    expect(KEY_BASE_NOTE).toBe(48)
    expect(keyNote('KeyA')).toBe(48)
    expect(noteName(keyNote('KeyA') ?? 0)).toBe('C3')
    expect(keyNote('KeyJ')).toBe(59)
    expect(keyNote('KeyK')).toBe(60)
    expect(keyNote('Quote')).toBe(65)
  })

  it('shifts by whole octaves and clamps the shift', () => {
    expect(keyNote('KeyA', 1)).toBe(60)
    expect(keyNote('KeyA', 2)).toBe(72)
    expect(keyNote('KeyA', -2)).toBe(24)
    expect(clampOctave(9)).toBe(OCTAVE_MAX)
    expect(clampOctave(-9)).toBe(OCTAVE_MIN)
    expect(clampOctave(Number.NaN)).toBe(0)
    // A wild shift cannot escape the MIDI range.
    expect(keyNote('Quote', 9)).toBeLessThanOrEqual(127)
  })

  it('reports the reachable range for the panel', () => {
    expect(keyRange(0)).toEqual({ low: 48, high: 65 })
    expect(keyRange(2)).toEqual({ low: 72, high: 89 })
    expect(keyRange(-2)).toEqual({ low: 24, high: 41 })
  })
})
