import { useCallback, useEffect, useState } from 'react'
import { HeaderBar } from './components/HeaderBar'
import type { ThemeId } from './components/HeaderBar'
import { FunRack } from './components/FunRack'
import { Oscilloscope } from './components/Oscilloscope'
import { SourcesPanel } from './components/SourcesPanel'
import { FunEngine } from './engine/engine'
import type { EngineSnapshot } from './engine/engine'
import { DEFAULT_SLOT_CONFIGS } from './engine/funCatalog'
import { createSourcesConfig } from './engine/sources'
import type {
  FunEquationId,
  FunSlotConfig,
  FunSlotId,
  SignalSourceId,
  SourcesConfig,
} from './engine/types'

/** Refresh rate of the numeric readouts. The canvas itself runs at the display rate. */
const HUD_INTERVAL_MS = 66

function App() {
  const [engine] = useState(() => new FunEngine(DEFAULT_SLOT_CONFIGS, createSourcesConfig()))

  const [slots, setSlots] = useState<FunSlotConfig[]>(() =>
    DEFAULT_SLOT_CONFIGS.map((slot) => ({ ...slot })),
  )
  const [sources, setSources] = useState<SourcesConfig>(() => createSourcesConfig())
  const [theme, setTheme] = useState<ThemeId>('studio')
  const [frozen, setFrozen] = useState(false)
  const [timebaseMs, setTimebaseMs] = useState(250)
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
    setSlots((current) =>
      current.map((slot) => (slot.id === slotId ? { ...slot, equationId } : slot)),
    )
  }, [])

  const handleInputChange = useCallback(
    (slotId: FunSlotId, which: 'a' | 'b', source: SignalSourceId) => {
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
      />

      <main className="grid min-h-0 flex-1 gap-3 overflow-hidden p-3 lg:grid-cols-[minmax(300px,340px)_minmax(0,1fr)]">
        <div className="min-h-0 overflow-y-auto pr-1">
          <SourcesPanel config={sources} values={snapshot.sources} onChange={setSources} />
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
