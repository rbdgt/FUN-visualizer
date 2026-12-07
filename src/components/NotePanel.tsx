import { useState } from 'react'
import {
  KEY_BASE_NOTE,
  OCTAVE_MAX,
  OCTAVE_MIN,
  keyRange,
} from '../input/keyMap'
import type { NoteInputController } from '../hooks/useNoteInput'
import { useIsNarrow } from '../hooks/useIsNarrow'
import { noteName, unitToVelocity } from '../input/notes'
import { Panel, SliderRow, Toggle } from './controls'

const LEGEND = 'A W S E D F T G Y H U J K · Z / X octave · Space = freeze'

function OctaveButton({ label, onClick, title }: { label: string; onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="rounded-[calc(var(--radius-ui)/2)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] px-2 py-0.5 text-[11px] text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]"
    >
      {label}
    </button>
  )
}

/**
 * Drop focus after a toggle.
 *
 * The note listener runs on `window`, so a focused checkbox would keep swallowing Space
 * (toggling itself instead of freezing the scope). Blurring keeps the keyboard where the
 * player expects it: on the app.
 */
function blurAfterToggle(): void {
  const active = document.activeElement
  if (active instanceof HTMLElement) active.blur()
}

/**
 * Note input controls.
 *
 * Notes are transient: they trigger the envelope and feed the velocity source, but they are
 * never written into the patch, so playing never marks it "Custom" or lands in a saved file.
 */
export function NotePanel({ input }: { input: NoteInputController }) {
  const { note } = input
  const range = keyRange(input.octave)
  // Collapsible only in the stacked layout, where the page scrolls (see useIsNarrow).
  const narrow = useIsNarrow()
  const [collapsed, setCollapsed] = useState(false)

  return (
    <Panel
      title="Note input"
      subtitle="Computer keys or a MIDI device trigger the envelope"
      collapsible={narrow}
      collapsed={collapsed}
      onToggleCollapsed={() => setCollapsed((current) => !current)}
    >
      <div className="flex flex-col gap-3">
        <Toggle
          checked={input.keysEnabled}
          onChange={() => {
            input.toggleKeys()
            blurAfterToggle()
          }}
          label="Computer keys"
        />

        <div className="flex items-center gap-2">
          <span className="text-[11px] uppercase tracking-wider text-[color:var(--text-muted)]">
            Octave
          </span>
          <OctaveButton
            label="−"
            onClick={() => input.setOctave(input.octave - 1)}
            title={`Shift the keyboard down (${OCTAVE_MIN} .. ${OCTAVE_MAX}), or press Z`}
          />
          <span className="tabular w-6 text-center text-xs text-[color:var(--text-primary)]">
            {input.octave > 0 ? `+${input.octave}` : input.octave}
          </span>
          <OctaveButton
            label="+"
            onClick={() => input.setOctave(input.octave + 1)}
            title={`Shift the keyboard up (${OCTAVE_MIN} .. ${OCTAVE_MAX}), or press X`}
          />
          <span className="tabular ml-auto text-[10px] text-[color:var(--text-muted)]">
            {noteName(range.low)}–{noteName(range.high)}
          </span>
        </div>

        <SliderRow
          label="Key velocity"
          value={input.keyVelocity}
          min={0.05}
          max={1}
          step={0.01}
          decimals={2}
          onChange={input.setKeyVelocity}
          resets={[0.5, 0.79, 1]}
          title="Keystrokes cannot carry velocity, so keyboard notes use this value (MIDI devices send their own)"
        />

        {input.midiSupported ? (
          <Toggle
            checked={input.midiEnabled}
            onChange={() => {
              input.toggleMidi()
              blurAfterToggle()
            }}
            label="MIDI device"
          />
        ) : (
          <p className="text-[11px] text-[color:var(--text-muted)]">
            This browser has no Web MIDI (Safari), so only the keyboard is available.
          </p>
        )}

        {input.midiEnabled ? (
          <p className="truncate text-[10px] text-[color:var(--text-muted)]">
            {input.midiDevices.length > 0
              ? input.midiDevices.join(', ')
              : 'Waiting for a MIDI device…'}
          </p>
        ) : null}

        <div className="flex flex-col gap-0.5 border-t border-[color:var(--border-subtle)] pt-2 text-[10px] text-[color:var(--text-muted)]">
          <div className="tabular flex items-center justify-between gap-2">
            <span>
              {note.active
                ? `${noteName(note.note)} · held`
                : input.lastNote !== null
                  ? `${noteName(input.lastNote)} · last`
                  : '—'}
            </span>
            <span>
              {note.active
                ? `vel ${unitToVelocity(note.velocity)} (${note.velocity.toFixed(3)})`
                : 'idle'}
            </span>
          </div>
          <div className="tabular flex items-center justify-between gap-2">
            <span>{LEGEND}</span>
            <span>base {noteName(KEY_BASE_NOTE)}</span>
          </div>
        </div>
      </div>
    </Panel>
  )
}
