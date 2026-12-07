import { describe, expect, it } from 'vitest'
import {
  A4_HZ,
  A4_NOTE,
  clampNote,
  noteName,
  noteToFrequency,
  unitToVelocity,
  velocityToUnit,
} from '../notes'

describe('midi notes', () => {
  it('names notes with sharps and octave numbers', () => {
    expect(noteName(0)).toBe('C-1')
    expect(noteName(60)).toBe('C4')
    expect(noteName(61)).toBe('C#4')
    expect(noteName(69)).toBe('A4')
    expect(noteName(127)).toBe('G9')
  })

  it('clamps note numbers instead of trusting them', () => {
    expect(clampNote(-5)).toBe(0)
    expect(clampNote(200)).toBe(127)
    expect(clampNote(60.4)).toBe(60)
    expect(clampNote(60.6)).toBe(61)
    expect(clampNote(Number.NaN)).toBe(A4_NOTE)
  })

  it('tunes equal temperament around A4 = 440', () => {
    expect(noteToFrequency(A4_NOTE)).toBeCloseTo(A4_HZ, 6)
    expect(noteToFrequency(81)).toBeCloseTo(880, 6)
    expect(noteToFrequency(57)).toBeCloseTo(220, 6)
    expect(noteToFrequency(60)).toBeCloseTo(261.6256, 3)
    expect(noteToFrequency(0)).toBeCloseTo(8.1758, 3)
  })

  it('converts velocity both ways', () => {
    expect(velocityToUnit(0)).toBe(0)
    expect(velocityToUnit(127)).toBe(1)
    expect(velocityToUnit(64)).toBeCloseTo(64 / 127, 6)
    expect(velocityToUnit(-4)).toBe(0)
    expect(velocityToUnit(Number.NaN)).toBe(0)

    expect(unitToVelocity(0)).toBe(0)
    expect(unitToVelocity(1)).toBe(127)
    expect(unitToVelocity(0.79)).toBe(100)
    expect(unitToVelocity(Number.NaN)).toBe(0)
  })
})
