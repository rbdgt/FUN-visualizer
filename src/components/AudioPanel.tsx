import { useState } from 'react'
import {
  CUTOFF_MAX,
  CUTOFF_MIN,
  DEFAULT_CARRIER_HZ,
  DRIVE_MAX,
  DRIVE_MIN,
  FREQUENCY_MAX,
  FREQUENCY_MIN,
  LEVEL_MAX,
  LEVEL_MIN,
  PREVIEW_DESTINATIONS,
  PREVIEW_FILTERS,
  PREVIEW_SLOTS,
  PREVIEW_WAVEFORMS,
  Q_MAX,
  Q_MIN,
  carrierFor,
  cutoffFor,
  detuneFor,
  gainFor,
  resolvedFrequency,
} from '../audio/mapping'
import type {
  AudioPreviewSettings,
  PreviewDestination,
  PreviewFilterType,
  PreviewWaveform,
} from '../audio/mapping'
import { formatBipolar } from '../engine/math'
import type { FunSlotId } from '../engine/types'
import { useIsNarrow } from '../hooks/useIsNarrow'
import { Panel, Select, SliderRow, Toggle } from './controls'

interface AudioPanelProps {
  enabled: boolean
  /** False in browsers without Web Audio; the controls then explain themselves. */
  supported: boolean
  settings: AudioPreviewSettings
  /** Live output of the driving slot, for the readout. */
  value: number
  /** Frequency of the held note, or null when nothing is playing. */
  noteHz: number | null
  /** Name of the held note (e.g. "C4"), or null when nothing is playing. */
  noteLabel: string | null
  onToggle: () => void
  onChange: (settings: AudioPreviewSettings) => void
}

const SLOT_LABELS: Record<FunSlotId, string> = {
  fun1: 'FUN1 output (Y1)',
  fun2: 'FUN2 output (Y2)',
  fun3: 'FUN3 output (Y3)',
  fun4: 'FUN4 output (Y4)',
}

/**
 * Audio preview controls.
 *
 * The FUN output drives ONE destination at a time, through one `Drive` amount: this is an
 * audition bench, so the panel shows exactly which parameter is being moved and by how much.
 * The limiter sits after a gain that can never exceed `Level`, so a feedback FUN cannot blow
 * up the ears.
 */
export function AudioPanel({
  enabled,
  supported,
  settings,
  value,
  noteHz,
  noteLabel,
  onToggle,
  onChange,
}: AudioPanelProps) {
  const patch = (partial: Partial<AudioPreviewSettings>) => onChange({ ...settings, ...partial })
  // Collapsible only in the stacked layout, where the page scrolls (see useIsNarrow).
  const narrow = useIsNarrow()
  const [collapsed, setCollapsed] = useState(false)
  const override = settings.followNote ? noteHz : null
  const gain = gainFor(settings, value)
  const carrier = carrierFor(settings, override)
  const frequency = resolvedFrequency(settings, value, override)
  const detune = detuneFor(value, settings.drive)
  const cutoff = cutoffFor(settings.filterCutoffHz, value, settings.drive)

  // The readout resolves the one number the FUN is moving, in that destination's own units.
  const readoutLabel =
    settings.destination === 'level'
      ? 'gain (level scaled by the signal)'
      : settings.destination === 'pitch'
        ? 'detune · carrier'
        : 'filter corner'
  const readoutValue =
    settings.destination === 'level'
      ? gain.toFixed(3)
      : settings.destination === 'pitch'
        ? `${detune >= 0 ? '+' : '-'}${Math.abs(detune).toFixed(0)} ct · ${frequency.toFixed(1)} Hz`
        : cutoff >= 1000
          ? `${(cutoff / 1000).toFixed(2)} kHz`
          : `${cutoff.toFixed(0)} Hz`

  return (
    <Panel
      title="Audio preview"
      subtitle="One FUN into one destination · off at startup, silent when hidden"
      collapsible={narrow}
      collapsed={collapsed}
      onToggleCollapsed={() => setCollapsed((current) => !current)}
    >
      <div className="flex flex-col gap-3">
        {supported ? (
          <Toggle checked={enabled} onChange={onToggle} label="Preview on (Web Audio)" />
        ) : (
          <p className="text-[11px] text-[color:var(--text-muted)]">
            This browser does not expose the Web Audio API, so the preview is unavailable.
          </p>
        )}

        <Select
          label="Drive from"
          value={settings.slotId}
          onChange={(next) => patch({ slotId: next as FunSlotId })}
        >
          {PREVIEW_SLOTS.map((slotId) => (
            <option key={slotId} value={slotId}>
              {SLOT_LABELS[slotId]}
            </option>
          ))}
        </Select>

        <Select
          label="Waveform"
          value={settings.waveform}
          onChange={(next) => patch({ waveform: next as PreviewWaveform })}
        >
          {PREVIEW_WAVEFORMS.map((waveform) => (
            <option key={waveform.id} value={waveform.id}>
              {waveform.label}
            </option>
          ))}
        </Select>

        <Select
          label="Destination"
          value={settings.destination}
          onChange={(next) => patch({ destination: next as PreviewDestination })}
        >
          {PREVIEW_DESTINATIONS.map((destination) => (
            <option key={destination.id} value={destination.id}>
              {destination.label}
            </option>
          ))}
        </Select>

        <SliderRow
          label="Drive"
          value={settings.drive}
          min={DRIVE_MIN}
          max={DRIVE_MAX}
          step={0.01}
          decimals={2}
          onChange={(drive) => patch({ drive })}
          resets={[0, 1]}
          title="How hard the FUN drives the destination: 0 parks it at the base value, 1 is the full range (all of Level, one octave of detune, four octaves of cutoff)"
        />

        <SliderRow
          label="Level"
          value={settings.level}
          min={LEVEL_MIN}
          max={LEVEL_MAX}
          step={0.01}
          decimals={2}
          onChange={(level) => patch({ level })}
          resets={[0]}
          title="Master level: the loudness ceiling. When level is the destination the signal scales it; pitch and cutoff destinations leave it steady"
        />

        <SliderRow
          label="Carrier"
          value={settings.frequencyHz}
          min={FREQUENCY_MIN}
          max={FREQUENCY_MAX}
          step={1}
          scale="log"
          unit="Hz"
          decimals={0}
          onChange={(frequencyHz) => patch({ frequencyHz })}
          resets={[DEFAULT_CARRIER_HZ]}
          title="Oscillator frequency before tracking (40 .. 2000 Hz). Defaults to A440, the reference the pitch destination detunes around"
        />

        <Toggle
          checked={settings.followNote}
          onChange={(checked) => patch({ followNote: checked })}
          label="Carrier follows note"
        />

        {settings.destination === 'cutoff' ? (
          <div className="flex flex-col gap-2 rounded-[var(--radius-ui)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)]/40 p-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--text-muted)]">
              Filter
            </span>
            <Select
              label="Shape"
              value={settings.filterType}
              onChange={(next) => patch({ filterType: next as PreviewFilterType })}
            >
              {PREVIEW_FILTERS.map((filter) => (
                <option key={filter.id} value={filter.id}>
                  {filter.label}
                </option>
              ))}
            </Select>
            <SliderRow
              label="Cutoff"
              value={settings.filterCutoffHz}
              min={CUTOFF_MIN}
              max={CUTOFF_MAX}
              step={1}
              scale="log"
              unit="Hz"
              decimals={0}
              onChange={(filterCutoffHz) => patch({ filterCutoffHz })}
              title="Corner before tracking (40 Hz .. 12 kHz)"
            />
            <SliderRow
              label="Resonance"
              value={settings.filterQ}
              min={Q_MIN}
              max={Q_MAX}
              step={0.05}
              decimals={2}
              unit="Q"
              onChange={(filterQ) => patch({ filterQ })}
              title="Static resonance: the FUN drives the corner, not Q"
            />
          </div>
        ) : null}

        <div className="flex flex-col gap-0.5 border-t border-[color:var(--border-subtle)] pt-2 text-[10px] text-[color:var(--text-muted)]">
          <div className="tabular flex items-center justify-between gap-2">
            <span>
              {settings.slotId.toUpperCase()} y {formatBipolar(value)}
            </span>
            <span>drive {settings.drive.toFixed(2)}</span>
          </div>
          <div className="tabular flex items-center justify-between gap-2">
            <span>{readoutLabel}</span>
            <span>{readoutValue}</span>
          </div>
          {settings.followNote ? (
            <div className="tabular flex items-center justify-between gap-2">
              <span>{noteLabel ? `carrier from ${noteLabel}` : 'carrier at rest'}</span>
              <span>{carrier.toFixed(1)} Hz</span>
            </div>
          ) : null}
        </div>
      </div>
    </Panel>
  )
}
