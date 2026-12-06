import { FUN_EQUATIONS } from './engine/funCatalog'
import './index.css'

function App() {
  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <h1 className="text-2xl font-semibold">Kurzweil V.A.S.T. FUN Visualizer</h1>
      <p className="max-w-prose text-sm text-[color:var(--text-muted)]">
        {FUN_EQUATIONS.length} hardware-verified FUN equations registered. Signal sources, the
        fixed-rate engine and the oscilloscope land in the next phases.
      </p>
    </main>
  )
}

export default App
