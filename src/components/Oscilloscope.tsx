import { useCallback, useEffect, useRef, useState } from 'react'
import { TICK_MS } from '../engine/constants'
import { SLOT_IDS } from '../engine/engine'
import type { FunEngine } from '../engine/engine'
import type { FunSlotId } from '../engine/types'
import { useEngineLoop } from '../hooks/useEngineLoop'

type TraceKey = 'a' | 'b' | FunSlotId

const FALLBACK_COLORS: Record<TraceKey, string> = {
  a: '#22d3ee',
  b: '#fbbf24',
  fun1: '#ef4444',
  fun2: '#4ade80',
  fun3: '#a78bfa',
  fun4: '#f472b6',
}

/**
 * Line weight also encodes the family: inputs are thin, FUN outputs are thick, so an
 * input and an output stay distinguishable even when their hues are close.
 */
const INPUT_WIDTH = 1.25
const OUTPUT_WIDTH = 2

const TRACE_LABELS: Record<TraceKey, string> = {
  a: 'A',
  b: 'B',
  fun1: 'Y1',
  fun2: 'Y2',
  fun3: 'Y3',
  fun4: 'Y4',
}

/** Traces visible on first load: both inputs of the focus slot, plus FUN1's output. */
const DEFAULT_VISIBLE_TRACES: Record<TraceKey, boolean> = {
  a: true,
  b: true,
  fun1: true,
  fun2: false,
  fun3: false,
  fun4: false,
}

interface OscilloscopeProps {
  engine: FunEngine
  timebaseMs: number
  theme: string
  /** Sizing comes from the shell: it owns how tall the scope is at each breakpoint. */
  className?: string
}

function readPalette(): Record<TraceKey, string> {
  if (typeof window === 'undefined') return FALLBACK_COLORS
  const styles = getComputedStyle(document.documentElement)
  const pick = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback
  return {
    a: pick('--trace-a', FALLBACK_COLORS.a),
    b: pick('--trace-b', FALLBACK_COLORS.b),
    fun1: pick('--trace-fun1', FALLBACK_COLORS.fun1),
    fun2: pick('--trace-fun2', FALLBACK_COLORS.fun2),
    fun3: pick('--trace-fun3', FALLBACK_COLORS.fun3),
    fun4: pick('--trace-fun4', FALLBACK_COLORS.fun4),
  }
}

export function Oscilloscope({ engine, timebaseMs, theme, className = '' }: OscilloscopeProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sizeRef = useRef({ width: 0, height: 0 })

  const [colors, setColors] = useState<{ palette: Record<TraceKey, string>; grid: string }>({
    palette: FALLBACK_COLORS,
    grid: 'rgba(148, 163, 184, 0.14)',
  })

  const [focus, setFocus] = useState<FunSlotId>('fun1')
  const [show, setShow] = useState<Record<TraceKey, boolean>>(() => ({
    ...DEFAULT_VISIBLE_TRACES,
  }))

  useEffect(() => {
    // Read the theme tokens after the parent has applied data-theme for this render.
    const frame = requestAnimationFrame(() => {
      const styles = getComputedStyle(document.documentElement)
      setColors({
        palette: readPalette(),
        grid: styles.getPropertyValue('--grid-line').trim() || 'rgba(148, 163, 184, 0.14)',
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [theme])

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      sizeRef.current = { width: rect.width, height: rect.height }
      canvas.width = Math.max(1, Math.round(rect.width * dpr))
      canvas.height = Math.max(1, Math.round(rect.height * dpr))
      canvas.style.width = `${rect.width}px`
      canvas.style.height = `${rect.height}px`
      const ctx = canvas.getContext('2d')
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(wrap)
    return () => observer.disconnect()
  }, [])

  const draw = useCallback(
    (eng: FunEngine) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const { width, height } = sizeRef.current
      if (width <= 1 || height <= 1) return

      const { palette, grid } = colors
      ctx.clearRect(0, 0, width, height)

      // Grid: zero line, +/-0.5 lines and eight vertical divisions.
      ctx.strokeStyle = grid
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let i = 1; i < 8; i += 1) {
        const x = Math.round((width * i) / 8) + 0.5
        ctx.moveTo(x, 0)
        ctx.lineTo(x, height)
      }
      for (const value of [-0.5, 0, 0.5]) {
        const y = Math.round(((1 - value) / 2) * height) + 0.5
        ctx.moveTo(0, y)
        ctx.lineTo(width, y)
      }
      ctx.stroke()

      const samples = Math.max(2, Math.round(timebaseMs / TICK_MS))

      const stroke = (data: Float32Array, color: string, lineWidth: number) => {
        if (data.length < 2) return
        ctx.strokeStyle = color
        ctx.lineWidth = lineWidth
        ctx.beginPath()
        const step = width / (data.length - 1)
        for (let i = 0; i < data.length; i += 1) {
          const x = i * step
          const y = ((1 - data[i]) / 2) * height
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
      }

      if (show.a) stroke(eng.readTrace(focus, 'a', samples), palette.a, INPUT_WIDTH)
      if (show.b) stroke(eng.readTrace(focus, 'b', samples), palette.b, INPUT_WIDTH)
      for (const slotId of SLOT_IDS) {
        if (show[slotId]) stroke(eng.readTrace(slotId, 'y', samples), palette[slotId], OUTPUT_WIDTH)
      }
    },
    [colors, focus, show, timebaseMs],
  )

  useEngineLoop(engine, draw)

  const toggle = (key: TraceKey) => setShow((current) => ({ ...current, [key]: !current[key] }))
  return (
    <section
      className={`flex min-h-0 flex-col gap-2 overflow-hidden rounded-[var(--radius-ui)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-panel)] p-3 ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-xs font-semibold uppercase tracking-wider text-[color:var(--text-muted)]">
          Oscilloscope · {timebaseMs} ms window
        </h2>

        {(['a', 'b'] as TraceKey[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => toggle(key)}
            aria-pressed={show[key]}
            className="rounded-[var(--radius-ui)] border px-2 py-0.5 text-[11px] font-medium"
            style={{
              borderColor: colors.palette[key],
              borderWidth: 1,
              color: colors.palette[key],
              opacity: show[key] ? 1 : 0.4,
            }}
            title={`Show input ${key.toUpperCase()} of ${focus.toUpperCase()} (thin line)`}
          >
            {TRACE_LABELS[key]}
          </button>
        ))}

        <select
          value={focus}
          onChange={(event) => setFocus(event.target.value as FunSlotId)}
          aria-label="Slot whose inputs are displayed"
          className="rounded-[var(--radius-ui)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] px-2 py-0.5 text-[11px] text-[color:var(--text-primary)]"
        >
          {SLOT_IDS.map((slotId) => (
            <option key={slotId} value={slotId}>
              {slotId.toUpperCase()} inputs
            </option>
          ))}
        </select>

        {SLOT_IDS.map((slotId) => (
          <button
            key={slotId}
            type="button"
            onClick={() => toggle(slotId)}
            aria-pressed={show[slotId]}
            className="rounded-[var(--radius-ui)] border px-2 py-0.5 text-[11px] font-medium"
            style={{
              borderColor: colors.palette[slotId],
              borderWidth: 2,
              color: colors.palette[slotId],
              opacity: show[slotId] ? 1 : 0.4,
            }}
            title={`Show ${slotId.toUpperCase()} output (thick line)`}
          >
            {TRACE_LABELS[slotId]}
          </button>
        ))}
      </div>

      <div ref={wrapRef} className="relative min-h-[220px] w-full flex-1 overflow-hidden">
        <canvas ref={canvasRef} className="absolute inset-0" role="img" aria-label="FUN traces" />
      </div>
    </section>
  )
}
