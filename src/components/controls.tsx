import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  clampToRange,
  decimalsForStep,
  positionToValue,
  snapToStep,
  valueToPosition,
  wheelPosition,
} from '../lib/controlScale'
import type { ScaleKind } from '../lib/controlScale'

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
  /** Offer a collapse toggle — used by the single-column layout, where the page scrolls. */
  collapsible = false,
  collapsed = false,
  onToggleCollapsed,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  collapsible?: boolean
  collapsed?: boolean
  onToggleCollapsed?: () => void
}) {
  const hideBody = collapsible && collapsed
  // A panel is a card, never a squeezed flex item: `shrink-0` stops a scrolling column from
  // handing its children less height than their content, which lets one panel's body paint over
  // the next (the envelope leaking past Sources, the audio card riding over it).
  return (
    <section
      className={`flex min-h-0 shrink-0 flex-col gap-2 rounded-[var(--radius-ui)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-panel)] p-3 ${className}`}
    >
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--text-muted)]">
            {title}
          </h2>
          {subtitle ? (
            <p className="text-[10px] text-[color:var(--text-muted)] opacity-80">{subtitle}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {collapsible ? (
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-expanded={!collapsed}
              title={collapsed ? `Expand ${title}` : `Collapse ${title}`}
              className="rounded-[calc(var(--radius-ui)/2)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] px-1.5 py-0.5 text-[10px] text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]"
            >
              {collapsed ? '▸' : '▾'}
            </button>
          ) : null}
        </div>
      </header>
      {hideBody ? null : children}
    </section>
  )
}

function resetLabel(value: number): string {
  if (value === 1) return '+1'
  if (value === -1) return '-1'
  if (value === 0.5) return '.5'
  return `${value}`
}

export interface SliderRowProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  /** Reset chips, e.g. [-1, 0, 1]. */
  resets?: number[]
  /** Unit shown after the numeric field, e.g. "Hz". */
  unit?: string
  /** Decimals in the field; defaults to the precision implied by `step`. */
  decimals?: number
  /** Log ranges (e.g. 0.05..20 Hz) keep their useful part spread across the slider. */
  scale?: ScaleKind
  title?: string
  /**
   * Accessible name for the numeric field, when `label` is an abbreviation the eye can read
   * but a screen reader cannot ("A" for Attack).
   */
  ariaLabel?: string
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step,
  onChange,
  resets,
  unit,
  decimals,
  scale = 'linear',
  title,
  ariaLabel,
}: SliderRowProps) {
  const places = decimals ?? decimalsForStep(step)
  // While the field is focused the raw text is kept locally, so typing "-" or "0." does
  // not fight with reformatting. Everything committed is clamped and snapped to `step`.
  const [draft, setDraft] = useState<string | null>(null)
  const rangeRef = useRef<HTMLInputElement | null>(null)

  const apply = useCallback(
    (next: number) => onChange(snapToStep(clampToRange(next, min, max), step, places)),
    [onChange, min, max, step, places],
  )

  // Wheel over the track nudges the value. React's `onWheel` is attached passively at the root,
  // where `preventDefault()` is ignored, so this is a native listener - and it is only
  // swallowed when it actually moves something, so the page still scrolls at the ends.
  //
  // The listener is attached once and reads the current props through `wheelRef`; wiring it to
  // `apply` directly would re-subscribe on every render, and this app re-renders at the 15 Hz
  // readout rate.
  const wheelRef = useRef({ apply, min, max, scale })
  useEffect(() => {
    wheelRef.current = { apply, min, max, scale }
  })
  useEffect(() => {
    const node = rangeRef.current
    if (!node) return
    const onWheel = (event: WheelEvent) => {
      const next = wheelPosition(Number(node.value), event.deltaY, event.shiftKey)
      if (next === null) return
      event.preventDefault()
      const { apply, min, max, scale } = wheelRef.current
      apply(positionToValue(next, min, max, scale))
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [])

  const commit = (raw: string) => {
    const parsed = Number.parseFloat(raw.replace(',', '.'))
    if (Number.isFinite(parsed)) apply(parsed)
    setDraft(null)
  }

  const handleTyping = (raw: string) => {
    setDraft(raw)
    const parsed = Number.parseFloat(raw.replace(',', '.'))
    // Live-update only when the typed value is already inside the legal range, so a
    // half-typed "5" for a -1..1 control does not slam the signal to the limit.
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) apply(parsed)
  }

  const nudge = (direction: 1 | -1, factor: number) => {
    apply(value + step * direction * factor)
    setDraft(null)
  }

  return (
    <div className="flex min-w-0 flex-col gap-0.5" title={title}>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[11px] uppercase tracking-wider text-[color:var(--text-muted)]">
          {label}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          <input
            type="text"
            inputMode="decimal"
            value={draft ?? value.toFixed(places)}
            aria-label={ariaLabel ?? `${label} value`}
            title="Type a value, or press Up/Down (Shift for x10)"
            onFocus={(event) => {
              setDraft(value.toFixed(places))
              event.currentTarget.select()
            }}
            onChange={(event) => handleTyping(event.target.value)}
            onBlur={(event) => commit(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                commit(event.currentTarget.value)
                event.currentTarget.blur()
              } else if (event.key === 'Escape') {
                setDraft(null)
                event.currentTarget.blur()
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                nudge(1, event.shiftKey ? 10 : 1)
              } else if (event.key === 'ArrowDown') {
                event.preventDefault()
                nudge(-1, event.shiftKey ? 10 : 1)
              }
            }}
            className="tabular w-full min-w-0 max-w-[5.5rem] rounded-[calc(var(--radius-ui)/1.5)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] px-1.5 py-0.5 text-right text-xs text-[color:var(--text-primary)] outline-none focus:border-[color:var(--accent-primary)]"
          />
          {unit ? (
            <span className="shrink-0 whitespace-nowrap text-[10px] text-[color:var(--text-muted)]">
              {unit}
            </span>
          ) : null}
        </span>
      </div>
      <div className="flex items-center gap-1">
        <input
          ref={rangeRef}
          type="range"
          min={0}
          max={100}
          step={0.1}
          value={valueToPosition(value, min, max, scale)}
          onChange={(event) => apply(positionToValue(Number(event.target.value), min, max, scale))}
          aria-label={label}
          className="h-5 w-full cursor-pointer accent-[color:var(--accent-primary)]"
        />
        {resets?.map((reset) => (
          <button
            key={reset}
            type="button"
            onClick={() => apply(reset)}
            className="shrink-0 rounded-[calc(var(--radius-ui)/2)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] px-1.5 py-0.5 text-[10px] text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]"
            title={`Set ${label} to ${reset}`}
          >
            {resetLabel(reset)}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Select({
  label,
  value,
  onChange,
  children,
  ariaLabel,
}: {
  label?: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
  ariaLabel?: string
}) {
  return (
    <label className="flex flex-col gap-1">
      {label ? (
        <span className="text-[11px] uppercase tracking-wider text-[color:var(--text-muted)]">
          {label}
        </span>
      ) : null}
      <select
        value={value}
        aria-label={ariaLabel ?? label}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-[var(--radius-ui)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] px-2 py-1 text-xs text-[color:var(--text-primary)]"
      >
        {children}
      </select>
    </label>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[color:var(--text-muted)]">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-[color:var(--accent-primary)]"
      />
      {label}
    </label>
  )
}
