import type { ReactNode } from 'react'
import { formatBipolar } from '../engine/math'

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section
      className={`flex min-h-0 flex-col gap-2 rounded-[var(--radius-ui)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-panel)] p-3 ${className}`}
    >
      <header className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--text-muted)]">
            {title}
          </h2>
          {subtitle ? (
            <p className="text-[10px] text-[color:var(--text-muted)] opacity-80">{subtitle}</p>
          ) : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

function resetLabel(value: number): string {
  if (value === 1) return '+1'
  if (value === -1) return '-1'
  if (value === 0.5) return '.5'
  return `${value}`
}

interface SliderRowProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  /** Reset chips, e.g. [-1, 0, 1]. */
  resets?: number[]
  format?: (value: number) => string
  title?: string
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step,
  onChange,
  resets,
  format,
  title,
}: SliderRowProps) {
  const display = format ? format(value) : formatBipolar(value)
  return (
    <div className="flex flex-col gap-1" title={title}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] uppercase tracking-wider text-[color:var(--text-muted)]">
          {label}
        </span>
        <span className="tabular text-xs text-[color:var(--text-primary)]">{display}</span>
      </div>
      <div className="flex items-center gap-1">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-label={label}
          className="h-1 w-full cursor-pointer accent-[color:var(--accent-primary)]"
        />
        {resets?.map((reset) => (
          <button
            key={reset}
            type="button"
            onClick={() => onChange(reset)}
            className="rounded-[calc(var(--radius-ui)/2)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] px-1.5 py-0.5 text-[10px] text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]"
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
