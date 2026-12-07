import { useRef } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import { FUN_EQUATIONS } from '../engine/funCatalog'

export type ThemeId = 'studio' | 'retro'

const TIMEBASE_OPTIONS = [50, 100, 250, 500, 1000, 2000] as const

interface HeaderBarProps {
  frozen: boolean
  onToggleFrozen: () => void
  onReset: () => void
  timebaseMs: number
  onTimebaseChange: (ms: number) => void
  theme: ThemeId
  onThemeChange: (theme: ThemeId) => void
  elapsedMs: number
  presetId: string
  presets: { id: string; name: string }[]
  onPresetChange: (id: string) => void
  onSavePatch: () => void
  onLoadPatch: (file: File) => void
  patchNotice: string | null
  /** True while the audio preview is producing sound. */
  audioOn: boolean
  /** False when the browser has no Web Audio; the panic button is then inert. */
  audioSupported: boolean
  /** Emergency stop: mute now, keep every setting. */
  onPanic: () => void
}

function Chip({
  active,
  children,
  onClick,
  title,
}: {
  active: boolean
  children: ReactNode
  onClick: () => void
  title?: string
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-[var(--radius-ui)] border px-2.5 py-1 text-xs font-medium transition-colors ${
        active
          ? 'border-[color:var(--accent-primary)] bg-[color:var(--accent-primary)] text-[color:var(--accent-contrast)]'
          : 'border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] text-[color:var(--text-muted)] hover:text-[color:var(--text-primary)]'
      }`}
    >
      {children}
    </button>
  )
}

export function HeaderBar({
  frozen,
  onToggleFrozen,
  onReset,
  timebaseMs,
  onTimebaseChange,
  theme,
  onThemeChange,
  elapsedMs,
  presetId,
  presets,
  onPresetChange,
  onSavePatch,
  onLoadPatch,
  patchNotice,
  audioOn,
  audioSupported,
  onPanic,
}: HeaderBarProps) {
  const fileRef = useRef<HTMLInputElement | null>(null)

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onLoadPatch(file)
  }
  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-[color:var(--border-subtle)] bg-[color:var(--bg-panel)] px-4 py-3">
      <div className="mr-auto flex items-center gap-3">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold tracking-wide text-[color:var(--text-primary)]">
            Kurzweil V.A.S.T. FUN Visualizer
          </h1>
          <p className="text-[11px] text-[color:var(--text-muted)]">
            {FUN_EQUATIONS.length} K2000/K2500 equations · 1 ms tick · 20 ms FUN latch
          </p>
        </div>
        {/*
          PANIC: the audio kill switch, next to the title so it can never be missed. Loud
          while the preview is sounding, inert when it is not.
        */}
        <button
          type="button"
          onClick={onPanic}
          disabled={!audioSupported || !audioOn}
          aria-label="Cut the audio output"
          title={
            audioOn
              ? 'Cut the audio output immediately (every setting is kept)'
              : 'Audio is already off'
          }
          className={`rounded-[var(--radius-ui)] border px-3 py-1 text-xs font-bold uppercase tracking-widest transition-colors ${
            audioOn
              ? 'border-[color:var(--danger)] bg-[color:var(--danger)] text-[color:var(--danger-contrast)] hover:opacity-90'
              : 'border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] text-[color:var(--text-muted)] opacity-60'
          }`}
        >
          Panic
        </button>
      </div>

      <label className="flex items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-[color:var(--text-muted)]">
          Patch
        </span>
        <select
          value={presetId}
          onChange={(event) => onPresetChange(event.target.value)}
          className="rounded-[var(--radius-ui)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] px-2 py-1 text-xs text-[color:var(--text-primary)]"
        >
          <option value="custom">Custom</option>
          {presets.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
      </label>

      <div className="flex items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-[color:var(--text-muted)]">
          Timebase
        </span>
        {TIMEBASE_OPTIONS.map((ms) => (
          <Chip
            key={ms}
            active={timebaseMs === ms}
            onClick={() => onTimebaseChange(ms)}
            title={`Show the last ${ms} ms`}
          >
            {ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`}
          </Chip>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <Chip active={!frozen} onClick={onToggleFrozen} title="Space bar toggles freeze">
          {frozen ? 'Frozen' : 'Running'}
        </Chip>
        <Chip active={false} onClick={onReset} title="Clear states and traces">
          Reset
        </Chip>
        <Chip active={false} onClick={onSavePatch} title="Download the current patch as JSON">
          Save
        </Chip>
        <Chip
          active={false}
          onClick={() => fileRef.current?.click()}
          title="Load a patch JSON file"
        >
          Load
        </Chip>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleFileChange}
          aria-label="Load patch file"
        />
        {patchNotice ? (
          <span className="text-[11px] text-[color:var(--accent-primary)]">{patchNotice}</span>
        ) : null}
        <span className="tabular w-20 text-right text-[11px] text-[color:var(--text-muted)]">
          {(elapsedMs / 1000).toFixed(2)}s
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-[color:var(--text-muted)]">
          Theme
        </span>
        <Chip active={theme === 'studio'} onClick={() => onThemeChange('studio')}>
          Studio
        </Chip>
        <Chip active={theme === 'retro'} onClick={() => onThemeChange('retro')}>
          Retro
        </Chip>
      </div>
    </header>
  )
}
