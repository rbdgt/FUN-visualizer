# Note input: how to land it

The keyboard/MIDI feature is finished but deliberately **not** on `main`. This is the map for
landing it without repeating the mistakes it already cost.

| | |
| --- | --- |
| Branch with the work | `feat/note-input` @ `5329532` — the feature (`58ef6dd`) plus the focus-guard and pitch-latch fix that is its tip |
| Superseded copy | `feat/ui-layout` @ `58d036f` — **do not merge**; cut before the current layout |
| `main` when this was written | `eced9ba` — 87 tests, 88.1 kB gzipped |

## Why it cannot simply be merged

It *was* merged once, on 2026-12-07, and reverted the same day (`7c946a0`): it landed without
instruction and was not working as intended.

A merge carries history, so merging `feat/note-input` again asks for everything that revert
removed. Worse, the layout commits on `feat/ui-layout` were written *against* the note-input
code, so replaying them onto `main` leaves a tree that imports modules the revert deleted — the
attempt produced 11 conflicting files and a result that could not compile.

Git merges history, not features. **Port the files onto a fresh branch from `main`** — the same
move that landed the layout (`feat/layout-main`, `f1374a3` → `07e4de0`).

## File map

**Copy verbatim** from `feat/note-input` — `main` has not touched these since the audio baseline
`4f2f87f`, so the branch's copy is simply "main + the feature":

| Path | What it adds |
| --- | --- |
| `src/input/notes.ts` | note names, A440 tuning, velocity 0..127 ⇄ 0..+1 |
| `src/input/keyMap.ts` | `event.code` → semitone, C3 base, `Z`/`X` octave shift, `keyRange()` |
| `src/input/noteStack.ts` | monophonic last-note priority: `pressNote`, `releaseNote`, `releaseAllNotes`, `idleNote()` |
| `src/input/overlay.ts` | `applyNoteInput(sources, note)` → the effective `SourcesConfig` |
| `src/input/focus.ts` | `isTextEntryTarget()` — which keystrokes belong to a field |
| `src/hooks/useNoteInput.ts` | keyboard + MIDI → note stack; `onNoteOn`, `lastNote`, `releaseAll` |
| `src/components/NotePanel.tsx` | the panel (a plain `Panel`, so it drops into any layout) |
| `src/midi/midiMessage.ts` | `parseMidiMessage()`: 0x90/0x80, velocity 0 = note-off, all else `null` |
| `src/midi/webMidi.ts` | `MidiConnector`, with an injectable `requestAccess` so tests use a fake |
| `src/audio/mapping.ts` | `followNote`, `carrierFor`, `resolvedFrequency`, `clampCarrier`, `NOTE_TAU_SEC` |
| `src/audio/preview.ts` | `carrierOverride` field + `setCarrierOverride()` |
| `src/audio/__tests__/mapping.test.ts` | carrier/latch tests |
| `src/input/__tests__/*` (5 files), `src/midi/__tests__/*` (2 files) | 33 tests |

**Hand-merge** — `main` has changed these since (layout, PANIC), so taking the branch's copy
wholesale would revert work:

| Path | What to add by hand |
| --- | --- |
| `src/App.tsx` | the three integration points below, plus `<NotePanel>` in the control column |
| `src/components/AudioPanel.tsx` | `noteHz` / `noteLabel` props, the follow-note toggle, the extra readout row — **keep** main's `@container` two-column grid |
| `src/hooks/useAudioPreview.ts` | `noteCarrierRef`, `applyCarrier()`, `setNoteCarrier()`, and extend `panic()` |
| `src/audio/__tests__/preview.test.ts` | carrier-override tests — **keep** main's idempotency test |

## The three integration points

**1. The overlay, not a patch edit.** `SourcesConfig` is the saved patch: writing a keystroke's
gate or velocity into it would mark the patch "Custom", persist a transient value and fight the
velocity slider. So `App` hands the engine a derived copy:

```tsx
useEffect(() => {
  engine.setSourcesConfig(applyNoteInput(sources, noteInput.note))
}, [engine, noteInput.note, sources])
```

**2. The carrier latch.** The pitch must arrive *with* the attack and stay through the release:

```tsx
const [latchedNote, setLatchedNote] = useState<number | null>(null)
const handleNoteOn = useCallback((note: number) => {
  setLatchedNote(note)
  audio.setNoteCarrier(noteToFrequency(note))   // synchronous, inside the key event
}, [audio])
const noteInput = useNoteInput({ onNoteOn: handleNoteOn })
```

`handleAudioSettings` clears `latchedNote` when `frequencyHz` changes (touching the Carrier
slider hands pitch control back), and `handlePanic` calls `noteInput.releaseAll()` *then*
`audio.panic()`.

**3. `PANIC` gains all-notes-off.** On `main` the handler is just `audio.panic()`; with note
input it must also release the held notes, or a key held across the panic re-opens the gate.

## Pitfalls that already cost time

- **Do not skip every form control in the key guard.** The first version ignored any
  `INPUT`/`SELECT`/`TEXTAREA`/`BUTTON`, so clicking the "Computer keys" checkbox (or a slider,
  or a trace toggle) killed the keyboard until you clicked a neutral spot. `isTextEntryTarget()`
  is the fixed rule: only text-like inputs, `textarea`, `select` and `contenteditable` keep
  keystrokes. The note toggles also blur themselves so Space keeps meaning *freeze*.
- **The pitch must latch and be applied synchronously.** Returning the carrier to A440 on
  note-off shifted the pitch *during the release tail*; sending it through a React effect plus
  the 12 ms smoothing ramp made the start of the attack sound at the old pitch. Hence
  `setCarrierOverride()` with `NOTE_TAU_SEC` (2 ms), called from `onNoteOn` inside the event.
- **`onNoteOn` must live in a ref** in the hook, or every render re-subscribes the keyboard
  listener mid-performance.
- **Map `event.code` → note at press time** (`keyedRef`): an octave change while a key is down
  must not orphan the release.
- **Release everything** on `blur`, `visibilitychange`, `pagehide`, toggle-off and unmount; a key
  let go of in an unfocused window otherwise leaves the envelope parked at sustain.
- **Keyboard velocity is a setting, not a measurement.** A keyboard cannot report velocity;
  `KEY_VELOCITY_DEFAULT` is 0.79 (≈ 100/127) and MIDI devices send their own.
- **Safari has no Web MIDI.** `MidiConnector.isSupported()` drives what the panel says; the
  keyboard path works everywhere.
- **No note/KEYNUM source for the FUNs.** There is no manual page for one, so it stays an
  overlay concern (rule 5). Adding one later needs a citation and `precision: 'approximate'`.
- **Do not reintroduce the layout bugs** while wiring the panel in: `Panel` is `shrink-0` and
  so are the pane wrappers (a squeezed flex child paints over its neighbour); the scope takes
  `flex-1` with a `min-h` floor while the FUN rack sits at its natural height.

## Steps

```powershell
git switch main; git pull --ff-only
git switch -c feat/note-input-port

# 1. copy the untouched files
git checkout feat/note-input -- src/input src/midi src/hooks/useNoteInput.ts src/components/NotePanel.tsx src/audio/mapping.ts src/audio/preview.ts src/audio/__tests__/mapping.test.ts

# 2. hand-merge the four overlapping files, using the branch as reference only
git diff feat/note-input -- src/App.tsx src/components/AudioPanel.tsx src/hooks/useAudioPreview.ts src/audio/__tests__/preview.test.ts

# 3. render <NotePanel input={noteInput} /> between Sources and the audio panel in App.tsx
npm run typecheck; npm run lint; npm test; npm run build
```

Expect **~125 tests** (87 now, plus 38 from the note-input suites) and about **+2 kB gzipped**
(the branch measured 90.2 kB against `main`'s 88.1 kB, budget 100 kB).

## Verification before asking for a merge

- Keys play immediately after ticking **Computer keys** — no need to click a neutral spot, and
  they keep working after touching a slider, a checkbox or a FUN card.
- Play a note and release it: the release tail keeps that pitch; the next note moves it; moving
  the **Carrier** slider takes the pitch back.
- **PANIC** while holding a key: silence, checkbox off, readout back to idle.
- Alt-tab away mid-note: the envelope releases rather than sticking at sustain.
- A MIDI device (Chrome/Edge/Firefox) appears in the panel and its velocity reaches the
  envelope; Safari says Web MIDI is unavailable.
- Both themes, and the layout at 1440 / 1100 / 800 px — the Note panel must not reintroduce the
  overlap or the horizontal scrollbar.

## Merge protocol (what we do now)

1. Push the branch and keep it on origin; branches are not deleted when they merge.
2. `main` moves **only on explicit instruction** — a merge publishes immediately.
3. `git switch main; git merge --ff-only <branch>; git push origin main`.
4. Confirm `HEAD` == `origin/main` and the Actions run is green (a red build never publishes).
5. Follow with a `docs:` commit recording the hash in `handoff.md` and moving the "green as of"
   reference in `starthere.md`; that publishes a second, docs-only build.
