// src/hooks/useNoteInput.ts
import { useCallback, useEffect, useRef, useState } from 'react'
import { OCTAVE_DOWN_CODE, OCTAVE_UP_CODE, clampOctave, keyNote } from '../input/keyMap'
import {
  createNoteInputState,
  currentNote,
  idleNote,
  pressNote,
  releaseAllNotes,
  releaseNote,
} from '../input/noteStack'
import type { NoteInputState, NoteState } from '../input/noteStack'
import { MidiConnector } from '../midi/webMidi'
import type { MidiNoteEvent } from '../midi/midiMessage'

/** Keystrokes cannot carry velocity, so keyboard notes use this value (about 100/127). */
export const KEY_VELOCITY_DEFAULT = 0.79

export interface NoteInputController {
  /** What is sounding right now (monophonic, last-note priority). */
  note: NoteState
  keysEnabled: boolean
  toggleKeys: () => void
  octave: number
  setOctave: (octave: number) => void
  keyVelocity: number
  setKeyVelocity: (velocity: number) => void
  midiSupported: boolean
  midiEnabled: boolean
  midiDevices: string[]
  toggleMidi: () => void
}

/**
 * Computer-keyboard and MIDI note input.
 *
 * Nothing here touches the patch: the sounding note is transient state that `App` overlays
 * onto the engine's source configuration for the tick, so a keystroke never marks the patch
 * "custom" or lands in `localStorage`. Notes are released on blur, on tab hide and on
 * unmount, because a key let go of while the window is unfocused would otherwise leave the
 * envelope parked at sustain.
 */
export function useNoteInput(): NoteInputController {
  const stackRef = useRef<NoteInputState>(createNoteInputState())
  const [note, setNote] = useState<NoteState>(idleNote)

  const [keysEnabled, setKeysEnabled] = useState(false)
  const [midiEnabled, setMidiEnabled] = useState(false)
  const [midiDevices, setMidiDevices] = useState<string[]>([])
  const [midiSupported] = useState(() => MidiConnector.isSupported())

  const [octave, setOctaveState] = useState(0)
  const octaveRef = useRef(0)
  const [keyVelocity, setKeyVelocityState] = useState(KEY_VELOCITY_DEFAULT)
  const keyVelocityRef = useRef(KEY_VELOCITY_DEFAULT)
  const midiEnabledRef = useRef(false)
  const connectorRef = useRef<MidiConnector | null>(null)
  /** MIDI note chosen when each physical key went down, so an octave change cannot orphan it. */
  const keyedRef = useRef(new Map<string, number>())

  const publish = useCallback(() => {
    setNote(currentNote(stackRef.current))
  }, [])

  const setOctave = useCallback((next: number) => {
    const clamped = clampOctave(next)
    octaveRef.current = clamped
    setOctaveState(clamped)
  }, [])

  const setKeyVelocity = useCallback((next: number) => {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(next) ? next : KEY_VELOCITY_DEFAULT))
    keyVelocityRef.current = clamped
    setKeyVelocityState(clamped)
  }, [])

  const releaseEverything = useCallback(() => {
    releaseAllNotes(stackRef.current)
    keyedRef.current.clear()
    publish()
  }, [publish])


  // --- computer keyboard -------------------------------------------------------------
  useEffect(() => {
    if (!keysEnabled) return

    const isFormControl = (target: EventTarget | null) => {
      const tag = (target as HTMLElement | null)?.tagName ?? ''
      return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON'
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (isFormControl(event.target)) return

      if (event.code === OCTAVE_DOWN_CODE || event.code === OCTAVE_UP_CODE) {
        const direction = event.code === OCTAVE_UP_CODE ? 1 : -1
        setOctave(octaveRef.current + direction)
        return
      }
      if (event.repeat) return

      const midiNote = keyNote(event.code, octaveRef.current)
      if (midiNote === null) return
      event.preventDefault()
      keyedRef.current.set(event.code, midiNote)
      pressNote(stackRef.current, midiNote, keyVelocityRef.current)
      publish()
    }

    const onKeyUp = (event: KeyboardEvent) => {
      const held = keyedRef.current.get(event.code)
      if (held === undefined) return
      keyedRef.current.delete(event.code)
      releaseNote(stackRef.current, held)
      publish()
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      releaseEverything()
    }
  }, [keysEnabled, publish, releaseEverything, setOctave])

  // --- never leave a note stuck ------------------------------------------------------
  useEffect(() => {
    const onBlur = () => releaseEverything()
    const onVisibility = () => {
      if (document.hidden) releaseEverything()
    }
    window.addEventListener('blur', onBlur)
    window.addEventListener('pagehide', onBlur)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pagehide', onBlur)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [releaseEverything])

  // --- MIDI devices ------------------------------------------------------------------
  const onMidiNote = useCallback(
    (event: MidiNoteEvent) => {
      if (event.type === 'noteOn') pressNote(stackRef.current, event.note, event.velocity)
      else releaseNote(stackRef.current, event.note)
      publish()
    },
    [publish],
  )

  const toggleMidi = useCallback(() => {
    if (midiEnabledRef.current) {
      connectorRef.current?.disconnect()
      connectorRef.current = null
      midiEnabledRef.current = false
      setMidiEnabled(false)
      setMidiDevices([])
      releaseEverything()
      return
    }
    if (!midiSupported) return

    const connector = new MidiConnector({ onNote: onMidiNote, onDevices: setMidiDevices })
    connectorRef.current = connector
    // Access needs a user gesture and may be refused; either way the panel simply stays off.
    void connector.connect().then((ok) => {
      if (connectorRef.current !== connector) return
      if (ok) {
        midiEnabledRef.current = true
        setMidiEnabled(true)
      } else {
        connectorRef.current = null
        setMidiDevices([])
      }
    })
  }, [midiSupported, onMidiNote, releaseEverything])

  useEffect(() => {
    return () => {
      connectorRef.current?.disconnect()
      connectorRef.current = null
      midiEnabledRef.current = false
    }
  }, [])

  return {
    note,
    keysEnabled,
    toggleKeys: () => setKeysEnabled((current) => !current),
    octave,
    setOctave,
    keyVelocity,
    setKeyVelocity,
    midiSupported,
    midiEnabled,
    midiDevices,
    toggleMidi,
  }
}