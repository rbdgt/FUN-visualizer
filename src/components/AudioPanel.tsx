import {
  DEPTH_MAX,
  DEPTH_MIN,
  FREQUENCY_MAX,
  FREQUENCY_MIN,
  LEVEL_MAX,
  LEVEL_MIN,
  PREVIEW_SLOTS,
  PREVIEW_WAVEFORMS,
  amplitudeFor,
  frequencyFor,
} from '../audio/mapping'
import type { AudioPreviewSettings, PreviewWaveform } from '../audio/mapping'
import { formatBipolar } from '../engine/math'
import type { FunSlotId } from '../engine/types'
import { Panel, Select, SliderRow, Toggle } from './controls'

interface AudioPanelProps {
  enabled: boolean
  /** False in browsers without Web Audio; the controls then explain themselves. */
  supported: boolean
  settings: AudioPreviewSettings
  /** Live output of the driving slot, for the readout. */
  value: number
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
 * The mapping is deliberately narrow and stated in the panel: level follows the unipolar
 * view of the chosen FUN output, pitch follows it as a detune offset. The limiter sits
 * after a gain that can never exceed `level`, so a feedback FUN cannot blow up the ears.
 */
export function AudioPanel({
  enabled,
  supported,
  settings,
  value,
  onToggle,
  onChange,
}: AudioPanelProps) {
  const patch = (partial: Partial<AudioPreviewSettings>) => onChange({ ...settings, ...partial })
  const gain = amplitudeFor(value, settings.level)
  const frequency = frequencyFor(settings, value)

  return (
    <Panel
      title="Audio preview"
      subtitle="One oscillator follows a FUN output · muted at startup"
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

        <SliderRow
          label="Level"
          value={settings.level}
          min={LEVEL_MIN}
          max={LEVEL_MAX}
          step={0.01}
          decimals={2}
          onChange={(level) => patch({ level })}
          resets={[0]}
          title="Master level. Muted by default; the signal scales it down, never up."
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
          title="Oscillator frequency before pitch tracking (40 .. 2000 Hz)"
        />

        <SliderRow
          label="Pitch track"
          value={settings.depthCents}
          min={DEPTH_MIN}
          max={DEPTH_MAX}
          step={10}
          unit="ct"
          decimals={0}
          onChange={(depthCents) => patch({ depthCents })}
          resets={[0]}
          title="Detune at y = +-1. 0 keeps a steady pitch; 1200 is one octave each way."
        />

        <div className="flex flex-col gap-0.5 border-t border-[color:var(--border-subtle)] pt-2 text-[10px] text-[color:var(--text-muted)]">
          <div className="tabular flex items-center justify-between gap-2">
            <span>
              {settings.slotId.toUpperCase()} y {formatBipolar(value)}
            </span>
            <span>gain {gain.toFixed(3)}</span>
          </div>
          <div className="tabular flex items-center justify-between gap-2">
            <span>level = (y + 1) / 2 · gain</span>
            <span>{frequency.toFixed(1)} Hz</span>
          </div>
        </div>
      </div>
    </Panel>
  )
}
