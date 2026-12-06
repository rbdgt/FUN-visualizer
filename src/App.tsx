import { useCallback, useEffect, useState } from 'react'
import { HeaderBar } from './components/HeaderBar'
import type { ThemeId } from './components/HeaderBar'
import { FunRack } from './components/FunRack'
import { Oscilloscope } from './components/Oscilloscope'
import { SourcesPanel } from './components/SourcesPanel'
import { FunEngine } from './engine/engine'
import type { EngineSnapshot } from './engine/engine'
import { DEFAULT_SLOT_CONFIGS, FUN_EQUATION_MAP } from './engine/funCatalog'
import { CUSTOM_PRESET_ID, PRESET_MAP, PRESETS } from './engine/presets'
import { createSourcesConfig } from './engine/sources'
import { SIGNAL_SOURCE_MAP } from './engine/synthModels'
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
}

/** Restore a saved session, rejecting anything whose equation or source no longer exists. */
function loadStored(): StoredState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredState>
    if (!parsed || !Array.isArray(parsed.slots) || !parsed.sources) return null
    if (!parsed.sources.controllers || !parsed.sources.lfo1 || !parsed.sources.env) return null

    const slots = parsed.slots.filter(
      (slot) =>
        slot &&
        FUN_EQUATION_MAP.has(slot.equationId) &&
        SIGNAL_SOURCE_MAP.has(slot.inputA) &&
        SIGNAL_SOURCE_MAP.has(slot.inputB),
    )
    if (slots.length !== 4) return null

    return {
      slots,
      sources: parsed.sources,
      theme: parsed.theme === 'k2000' ? 'k2000' : 'studio',
      timebaseMs: typeof parsed.timebaseMs === 'number' ? parsed.timebaseMs : 250,
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : CUSTOM_PRESET_ID,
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

  useEffect(() => {
    engine.setFrozen(frozen)
  }, [engine, frozen])

  useEffect(() => {
    engine.setSourcesConfig(sources)
  }, [engine, sources])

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
    const state: StoredState = { slots, sources, theme, timebaseMs, presetId }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Storage can be full or blocked; the app keeps working without persistence.
    }
  }, [presetId, slots, sources, theme, timebaseMs])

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
      />

      <main className="grid min-h-0 flex-1 gap-3 overflow-hidden p-3 lg:grid-cols-[minmax(300px,340px)_minmax(0,1fr)]">
        <div className="min-h-0 overflow-y-auto pr-1">
          <SourcesPanel config={sources} values={snapshot.sources} onChange={handleSourcesChange} />
        </div>

        <div className="flex min-h-0 flex-col gap-3">
          <Oscilloscope engine={engine} timebaseMs={timebaseMs} theme={theme} />
          <div className="min-h-0 overflow-y-auto pr-1">
            <FunRack
              slots={slots}
              readouts={snapshot.slots}
              onEquationChange={handleEquationChange}
              onInputChange={handleInputChange}
            />
          </div>
        </div>
      </main>
    </div>
  )
}

export default App
