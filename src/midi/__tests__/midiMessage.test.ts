import { describe, expect, it } from 'vitest'
import { parseMidiMessage } from '../midiMessage'

describe('midi message parsing', () => {
  it('reads note on with velocity', () => {
    expect(parseMidiMessage([0x90, 60, 100])).toEqual({
      type: 'noteOn',
      note: 60,
      velocity: 100 / 127,
    })
    // Any channel works.
    expect(parseMidiMessage([0x9f, 69, 127])).toMatchObject({ type: 'noteOn', note: 69, velocity: 1 })
  })

  it('treats note on with zero velocity as note off', () => {
    expect(parseMidiMessage([0x90, 60, 0])).toEqual({ type: 'noteOff', note: 60, velocity: 0 })
  })

  it('reads note off', () => {
    expect(parseMidiMessage([0x80, 64, 40])).toEqual({ type: 'noteOff', note: 64, velocity: 0 })
  })

  it('ignores everything that is not a note', () => {
    expect(parseMidiMessage([0xb0, 1, 64])).toBeNull() // CC
    expect(parseMidiMessage([0xe0, 0, 64])).toBeNull() // pitch bend
    expect(parseMidiMessage([0xd0, 64, 0])).toBeNull() // channel aftertouch
    expect(parseMidiMessage([0xf8])).toBeNull() // clock
    expect(parseMidiMessage([0x90, 60])).toBeNull() // truncated
  })

  it('survives missing data', () => {
    expect(parseMidiMessage(null)).toBeNull()
    expect(parseMidiMessage(undefined)).toBeNull()
    expect(parseMidiMessage([])).toBeNull()
  })

  it('clamps an out-of-range note', () => {
    expect(parseMidiMessage([0x90, 200, 64])).toMatchObject({ note: 127 })
  })
})
