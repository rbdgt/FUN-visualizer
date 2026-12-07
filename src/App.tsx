import { useCallback, useEffect, useState } from 'react'
import { clampSettings } from './audio/mapping'
import type { AudioPreviewSettings } from './audio/mapping'
import { AudioPanel } from './components/AudioPanel'
import { NotePanel } from './components/NotePanel'
import { HeaderBar } from './components/HeaderBar'
import type { ThemeId } from './components/HeaderBar'
import { FunRack } from './components/FunRack'
import { Oscilloscope } from './components/Oscilloscope'
import { SourcesPanel } from './components/SourcesPanel'
import { FunEngine } from './engine/engine'
import type { EngineSnapshot } from './engine/engine'
import { DEFAULT_SLOT_CONFIGS } from './engine/funCatalog'
import {
  parsePatch,
  patchFileName,
  serializePatch,
  validateSlots,
  validateSources,
} from './engine/patchFile'
import type { Patch } from './engine/patchFile'
import { CUSTOM_PRESET_ID, PRESET_MAP, PRESETS } from './engine/presets'
import { createSourcesConfig } from './engine/sources'
import { applyNoteInput } from './input/overlay'
import { noteName, noteToFrequency } from './input/notes'
import { useAudioPreview } from './hooks/useAudioPreview'
import { useNoteInput } from './hooks/useNoteInput'
import type {
  FunEquationId,
  FunSlotConfig,
  FunSlotId,
  SignalSourceId,
  SourcesConfig,
} from './engine/types'

/** Refresh rate of the numeric readouts. The canvas itself runs at the display rate. */
const HUD_INTERVAL_MS = 66
const STORAGE_KEY = 'fun-visualizer.v1'

interface StoredState {
  slots: FunSlotConfig[]
  sources: SourcesConfig
  theme: ThemeId
  timebaseMs: number
  presetId: string
  /** Preview settings only: the on/off flag is never stored, so a reload stays silent. */
  audio: AudioPreviewSettings
}

/** Restore a saved session, rejecting anything whose equation or source no longer exists. */
function loadStored(): StoredState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredState>
    const slots = validateSlots(parsed?.slots)
    const sources = validateSources(parsed?.sources)
    if (!slots || !sources) return null

    const storedTheme: string = typeof parsed.theme === 'string' ? parsed.theme : ''

    return {
      slots,
      sources,
      // "k2000" is this theme's pre-rename id; map it so old sessions still load.
      theme: storedTheme === 'retro' || storedTheme === 'k2000' ? 'retro' : 'studio',
      timebaseMs: typeof parsed.timebaseMs === 'number' ? parsed.timebaseMs : 250,
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : CUSTOM_PRESET_ID,
      audio: clampSettings(parsed.audio),
    }
  } catch {
    return null
  }
}

function App() {
  const [boot] = useState(loadStored)
  const [engine] = useState(
    () => new FunEngine(boot?.slots ?? DEFAULT_SLOT_CONFIGS, boot?.sources ?? createSourcesConfig()),
  )

  const [slots, setSlots] = useState<FunSlotConfig[]>(() =>
    (boot?.slots ?? DEFAULT_SLOT_CONFIGS).map((slot) => ({ ...slot })),
  )
  const [sources, setSources] = useState<SourcesConfig>(
    () => boot?.sources ?? createSourcesConfig(),
  )
  const [theme, setTheme] = useState<ThemeId>(() => boot?.theme ?? 'studio')
  const [frozen, setFrozen] = useState(false)
  const [timebaseMs, setTimebaseMs] = useState(() => boot?.timebaseMs ?? 250)
  const [presetId, setPresetId] = useState(() => boot?.presetId ?? CUSTOM_PRESET_ID)
  const [snapshot, setSnapshot] = useState<EngineSnapshot>(() => engine.snapshot())
  const [patchNotice, setPatchNotice] = useState<string | null>(null)
  // Audio is optional and starts muted; the graph is only built when the user switches it on.
  const audio = useAudioPreview(engine, boot?.audio)
  // The carrier latches to the last note played, so a release tail keeps its own pitch and
  // A440 is only the at-rest default (before the first note, or after touching the slider).
  const [latchedNote, setLatchedNote] = useState<number | null>(null)
  const handleNoteOn = useCallback(
    (note: number) => {
      setLatchedNote(note)
      // Called from inside the key event, so the pitch moves with the attack, not a frame later.
      audio.setNoteCarrier(noteToFrequency(note))
    },
    [audio],
  )
  // Note input is transient: it overlays the patch for the engine tick and never edits it.
  const noteInput = useNoteInput({ onNoteOn: handleNoteOn })
  const noteHz = latchedNote !== null ? noteToFrequency(latchedNote) : null
  const noteLabel = latchedNote !== null ? noteName(latchedNote) : null

  useEffect(() => {
    if (!patchNotice) return
    const id = window.setTimeout(() => setPatchNotice(null), 4000)
    return () => window.clearTimeout(id)
  }, [patchNotice])

  useEffect(() => {
    engine.setFrozen(frozen)
  }, [engine, frozen])

  useEffect(() => {
    // A held note opens the gate and drives the velocity source; with nothing held the
    // patch's own values (including a latched gate) reach the engine untouched.
    engine.setSourcesConfig(applyNoteInput(sources, noteInput.note))
  }, [engine, noteInput.note, sources])

  useEffect(() => {
    for (const slot of slots) {
      engine.setSlotEquation(slot.id, slot.equationId)
      engine.setSlotInputs(slot.id, slot.inputA, slot.inputB)
    }
  }, [engine, slots])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  // Persist the whole session so a reload restores the patch, theme and timebase.
  useEffect(() => {
    const state: StoredState = { slots, sources, theme, timebaseMs, presetId, audio: audio.settings }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Storage can be full or blocked; the app keeps working without persistence.
    }
  }, [audio.settings, presetId, slots, sources, theme, timebaseMs])

  useEffect(() => {
    const id = window.setInterval(() => setSnapshot(engine.snapshot()), HUD_INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [engine])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return
      const tag = (event.target as HTMLElement | null)?.tagName ?? ''
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON') return
      event.preventDefault()
      setFrozen((current) => !current)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleEquationChange = useCallback((slotId: FunSlotId, equationId: FunEquationId) => {
    setPresetId(CUSTOM_PRESET_ID)
    setSlots((current) =>
      current.map((slot) => (slot.id === slotId ? { ...slot, equationId } : slot)),
    )
  }, [])

  const handleInputChange = useCallback(
    (slotId: FunSlotId, which: 'a' | 'b', source: SignalSourceId) => {
      setPresetId(CUSTOM_PRESET_ID)
      setSlots((current) =>
        current.map((slot) =>
          slot.id === slotId
            ? { ...slot, ...(which === 'a' ? { inputA: source } : { inputB: source }) }
            : slot,
        ),
      )
    },
    [],
  )

  const handleSourcesChange = useCallback((next: SourcesConfig) => {
    setPresetId(CUSTOM_PRESET_ID)
    setSources(next)
  }, [])

  // Touching the Carrier slider hands pitch control back to it, so drop the latched note.
  const handleAudioSettings = useCallback(
    (next: AudioPreviewSettings) => {
      if (next.frequencyHz !== audio.settings.frequencyHz) setLatchedNote(null)
      audio.setSettings(next)
    },
    [audio],
  )

  /** Emergency stop: cut the audio and drop any held keys. Settings survive untouched. */
  const handlePanic = useCallback(() => {
    noteInput.releaseAll()
    audio.panic()
  }, [audio, noteInput])

  const handlePresetChange = useCallback(
    (id: string) => {
      const preset = PRESET_MAP.get(id)
      setPresetId(preset ? id : CUSTOM_PRESET_ID)
      if (!preset) return
      setSlots(preset.slots.map((slot) => ({ ...slot })))
      setSources(preset.sources)
      engine.reset()
      setSnapshot(engine.snapshot())
    },
    [engine],
  )

  const handleSavePatch = useCallback(() => {
    const preset = PRESET_MAP.get(presetId)
    const patch: Patch = {
      name: preset?.name ?? 'Custom patch',
      slots,
      sources,
      presetId,
    }
    const fileName = patchFileName(patch)
    const blob = new Blob([serializePatch(patch)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    URL.revokeObjectURL(url)
    setPatchNotice(`Saved ${fileName}`)
  }, [presetId, slots, sources])

  const handleLoadPatch = useCallback(
    async (file: File) => {
      try {
        const patch = parsePatch(await file.text())
        if (!patch) {
          setPatchNotice('Not a valid FUN patch file')
          return
        }
        setSlots(patch.slots)
        setSources(patch.sources)
        setPresetId(PRESET_MAP.has(patch.presetId) ? patch.presetId : CUSTOM_PRESET_ID)
        engine.reset()
        setSnapshot(engine.snapshot())
        setPatchNotice(`Loaded ${patch.name}`)
      } catch {
        setPatchNotice('Could not read that file')
      }
    },
    [engine],
  )

  const handleReset = useCallback(() => {
    engine.reset()
    setSnapshot(engine.snapshot())
  }, [engine])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <HeaderBar
        frozen={frozen}
        onToggleFrozen={() => setFrozen((current) => !current)}
        onReset={handleReset}
        timebaseMs={timebaseMs}
        onTimebaseChange={setTimebaseMs}
        theme={theme}
        onThemeChange={setTheme}
        elapsedMs={snapshot.tickCount}
        presetId={presetId}
        presets={PRESETS}
        onPresetChange={handlePresetChange}
        onSavePatch={handleSavePatch}
        onLoadPatch={handleLoadPatch}
        patchNotice={patchNotice}
        audioOn={audio.enabled}
        audioSupported={audio.supported}
        onPanic={handlePanic}
      />

      <main className="min-h-0 flex-1 overflow-y-auto p-3 lg:overflow-hidden">
        <div className="flex min-h-0 flex-col gap-3 lg:h-full lg:flex-row">
          {/*
            Left region. Below xl it is a single scrolling stack (Sources, then Note + Audio);
            at xl it splits into two independently scrolling panes, so the note and audio
            controls are always on screen without hunting through a 1500 px column.
          */}
          <div className="flex min-h-0 min-w-0 flex-col gap-3 lg:w-[300px] lg:shrink-0 lg:overflow-x-hidden lg:overflow-y-auto xl:w-auto xl:flex-row xl:overflow-hidden">
            <div className="flex min-h-0 min-w-0 flex-col gap-3 xl:w-[320px] xl:shrink-0 xl:overflow-x-hidden xl:overflow-y-auto xl:pr-1">
              <SourcesPanel
                config={sources}
                values={snapshot.sources}
                onChange={handleSourcesChange}
              />
            </div>

            <div className="flex min-h-0 min-w-0 flex-col gap-3 xl:w-[300px] xl:shrink-0 xl:overflow-x-hidden xl:overflow-y-auto xl:pr-1">
              <NotePanel input={noteInput} />
              <AudioPanel
                enabled={audio.enabled}
                supported={audio.supported}
                settings={audio.settings}
                value={snapshot.slots[audio.settings.slotId].y}
                noteHz={noteHz}
                noteLabel={noteLabel}
                onToggle={audio.toggle}
                onChange={handleAudioSettings}
              />
            </div>
          </div>

          {/*
            Scope + FUN rack. The scope takes a viewport-relative height while the page
            scrolls (narrow), and fills the remaining column height from lg up.
          */}
          <div className="flex min-h-0 min-w-0 flex-col gap-3 lg:flex-1">
            <Oscilloscope
              engine={engine}
              timebaseMs={timebaseMs}
              theme={theme}
              className="h-[clamp(220px,40vh,420px)] shrink-0 lg:h-auto lg:flex-1"
            />
            <div className="min-h-0 lg:overflow-y-auto lg:pr-1">
              <FunRack
                slots={slots}
                readouts={snapshot.slots}
                onEquationChange={handleEquationChange}
                onInputChange={handleInputChange}
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default App
