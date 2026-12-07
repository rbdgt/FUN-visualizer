// src/midi/webMidi.ts
/**
 * Web MIDI device access, wrapped so it can be tested without hardware.
 *
 * The connector talks to a small interface (`MidiAccessLike`) rather than the DOM types:
 * the default implementation adapts `navigator.requestMIDIAccess`, and tests hand in a fake
 * - the same trick `AudioPreview` uses for `AudioContext`. Chrome/Edge and Firefox 108+ have
 * Web MIDI; Safari does not, so callers must check `MidiConnector.isSupported()`.
 */
import { parseMidiMessage } from './midiMessage'
import type { MidiNoteEvent } from './midiMessage'

/** The parts of `MIDIInput` this module uses. */
export interface MidiInputLike {
  id: string
  name?: string | null
  state?: string
  onmidimessage: ((event: { data: ArrayLike<number> | null }) => void) | null
}

/** The parts of `MIDIAccess` this module uses. */
export interface MidiAccessLike {
  inputs: Map<string, MidiInputLike>
  onstatechange: ((event: unknown) => void) | null
}

export interface MidiConnectorOptions {
  onNote: (event: MidiNoteEvent) => void
  /** Called with the names of the inputs seen, so the panel can show what is connected. */
  onDevices?: (names: string[]) => void
  /** Injected for tests; defaults to `navigator.requestMIDIAccess`. */
  requestAccess?: () => Promise<MidiAccessLike>
}

export class MidiConnector {
  private access: MidiAccessLike | null = null
  private attached: MidiInputLike[] = []
  private readonly options: MidiConnectorOptions

  constructor(options: MidiConnectorOptions) {
    this.options = options
  }

  static isSupported(): boolean {
    if (typeof navigator === 'undefined') return false
    return typeof navigator.requestMIDIAccess === 'function'
  }

  get connected(): boolean {
    return this.access !== null
  }

  /**
   * Ask for access and start listening. Returns false when the browser has no Web MIDI or
   * the user dismisses the permission prompt - both are normal, not errors.
   */
  async connect(): Promise<boolean> {
    if (this.access) return true
    try {
      const request = this.options.requestAccess ?? defaultRequestAccess
      const access = await request()
      this.access = access
      access.onstatechange = () => {
        // A device was plugged in or removed: re-attach and refresh the name list.
        this.attach()
      }
      this.attach()
      return true
    } catch {
      this.access = null
      return false
    }
  }

  disconnect(): void {
    for (const input of this.attached) input.onmidimessage = null
    this.attached = []
    if (this.access) this.access.onstatechange = null
    this.access = null
    this.options.onDevices?.([])
  }

  private attach(): void {
    const access = this.access
    if (!access) return
    for (const input of this.attached) input.onmidimessage = null
    this.attached = []

    const names: string[] = []
    for (const input of access.inputs.values()) {
      if (input.state && input.state !== 'connected') continue
      input.onmidimessage = (event) => {
        const note = parseMidiMessage(event.data)
        if (note) this.options.onNote(note)
      }
      this.attached.push(input)
      names.push(input.name?.trim() || input.id)
    }
    this.options.onDevices?.(names)
  }
}

async function defaultRequestAccess(): Promise<MidiAccessLike> {
  // `MIDIAccess` is structurally compatible with `MidiAccessLike`; the cast is only here
  // because the DOM handler type takes `MIDIMessageEvent` rather than a bare `{ data }`.
  const access = await navigator.requestMIDIAccess({ sysex: false })
  return access as unknown as MidiAccessLike
}
