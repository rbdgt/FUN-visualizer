// src/midi/midiMessage.ts
/**
 * Minimal MIDI message parser for note input.
 *
 * Only channel-voice note on/off matters here: controllers, pitch bend, aftertouch, clock
 * and sysex are deliberately ignored, so a device sending everything still only moves the
 * envelope. Pure - the bytes are passed in, nothing is read from a device.
 */
import { clampNote, velocityToUnit } from '../input/notes'

export interface MidiNoteEvent {
  type: 'noteOn' | 'noteOff'
  /** 0..127 */
  note: number
  /** 0..+1, matching the engine's velocity source. */
  velocity: number
}

const NOTE_OFF = 0x80
const NOTE_ON = 0x90

/**
 * Parse one message, or `null` when it is not a note event.
 *
 * A note-on with velocity 0 is a note-off: many keyboards release notes that way instead of
 * sending 0x80, and the MIDI spec says to treat it as such.
 */
export function parseMidiMessage(data: ArrayLike<number> | null | undefined): MidiNoteEvent | null {
  if (!data || data.length < 3) return null
  const status = data[0] & 0xf0
  if (status !== NOTE_ON && status !== NOTE_OFF) return null

  const note = clampNote(data[1])
  const rawVelocity = data[2]

  if (status === NOTE_ON && rawVelocity > 0) {
    return { type: 'noteOn', note, velocity: velocityToUnit(rawVelocity) }
  }
  return { type: 'noteOff', note, velocity: 0 }
}
