import { formatBipolar } from '../engine/math'
import type { LfoConfig, LfoWaveform, SourceValues, SourcesConfig } from '../engine/types'
import { Panel, Select, SliderRow, Toggle } from './controls'

const WAVEFORMS: { id: LfoWaveform; label: string }[] = [
  { id: 'sine', label: 'Sine' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'square', label: 'Square' },
  { id: 'sawUp', label: 'Saw Up' },
  { id: 'sawDown', label: 'Saw Down' },
  { id: 'sampleHold', label: 'Sample & Hold' },
]

const RATE_MIN = 0.05
const RATE_MAX = 20

const rateToSlider = (hz: number) =>
  (Math.log(Math.min(Math.max(hz, RATE_MIN), RATE_MAX) / RATE_MIN) / Math.log(RATE_MAX / RATE_MIN)) *
  100
const sliderToRate = (t: number) => RATE_MIN * Math.pow(RATE_MAX / RATE_MIN, t / 100)

const unit = (value: number) => value.toFixed(3)
const seconds = (value: number) => `${value.toFixed(2)}s`

interface SourcesPanelProps {
  config: SourcesConfig
  values: SourceValues
  onChange: (config: SourcesConfig) => void
}

export function SourcesPanel({ config, values, onChange }: SourcesPanelProps) {
  const patchLfo = (key: 'lfo1' | 'lfo2', patch: Partial<LfoConfig>) =>
    onChange({ ...config, [key]: { ...config[key], ...patch } })

  const lfoSection = (key: 'lfo1' | 'lfo2', label: string) => {
    const lfo = config[key]
    const live = values[key]
    return (
      <div className="flex flex-col gap-2 rounded-[var(--radius-ui)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)]/40 p-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--text-muted)]">
            {label}
          </span>
          <span className="tabular text-xs text-[color:var(--text-primary)]">
            {formatBipolar(live)}
          </span>
        </div>
        <Select
          label="Shape"
          value={lfo.waveform}
          onChange={(value) => patchLfo(key, { waveform: value as LfoWaveform })}
        >
          {WAVEFORMS.map((waveform) => (
            <option key={waveform.id} value={waveform.id}>
              {waveform.label}
            </option>
          ))}
        </Select>
        <SliderRow
          label="Rate"
          value={rateToSlider(lfo.rateHz)}
          min={0}
          max={100}
          step={0.5}
          onChange={(value) => patchLfo(key, { rateHz: sliderToRate(value) })}
          format={() => `${lfo.rateHz.toFixed(2)} Hz`}
          title="0.05 .. 20 Hz (hardware LFO range)"
        />
        <SliderRow
          label="Phase"
          value={lfo.phaseOffset}
          min={0}
          max={1}
          step={0.01}
          onChange={(value) => patchLfo(key, { phaseOffset: value })}
          format={unit}
          resets={[0]}
        />
        <Toggle
          checked={lfo.bipolar}
          onChange={(checked) => patchLfo(key, { bipolar: checked })}
          label="Bipolar (-1..+1)"
        />
      </div>
    )
  }

  return (
    <Panel title="Sources" subtitle="Manual inputs, controllers, LFOs and envelope">
      <div className="flex flex-col gap-3">
        <div className="grid gap-2">
          <SliderRow
            label="Input A"
            value={config.manualA}
            min={-1}
            max={1}
            step={0.001}
            onChange={(value) => onChange({ ...config, manualA: value })}
            resets={[-1, 0, 1]}
          />
          <SliderRow
            label="Input B"
            value={config.manualB}
            min={-1}
            max={1}
            step={0.001}
            onChange={(value) => onChange({ ...config, manualB: value })}
            resets={[-1, 0, 1]}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <SliderRow
            label="PWheel"
            value={config.controllers.pwheel}
            min={-1}
            max={1}
            step={0.001}
            onChange={(value) =>
              onChange({ ...config, controllers: { ...config.controllers, pwheel: value } })
            }
            resets={[-1, 0, 1]}
          />
          <SliderRow
            label="MWheel"
            value={config.controllers.mwheel}
            min={0}
            max={1}
            step={0.001}
            onChange={(value) =>
              onChange({ ...config, controllers: { ...config.controllers, mwheel: value } })
            }
            format={unit}
            resets={[0, 1]}
          />
          <SliderRow
            label="MPress"
            value={config.controllers.mpress}
            min={0}
            max={1}
            step={0.001}
            onChange={(value) =>
              onChange({ ...config, controllers: { ...config.controllers, mpress: value } })
            }
            format={unit}
            resets={[0, 1]}
          />
          <SliderRow
            label="Data"
            value={config.controllers.data}
            min={0}
            max={1}
            step={0.001}
            onChange={(value) =>
              onChange({ ...config, controllers: { ...config.controllers, data: value } })
            }
            format={unit}
            resets={[0, 1]}
          />
          <SliderRow
            label="Foot"
            value={config.controllers.foot}
            min={0}
            max={1}
            step={0.001}
            onChange={(value) =>
              onChange({ ...config, controllers: { ...config.controllers, foot: value } })
            }
            format={unit}
            resets={[0, 1]}
          />
          <SliderRow
            label="Tempo"
            value={config.tempoBpm}
            min={20}
            max={300}
            step={1}
            onChange={(value) => onChange({ ...config, tempoBpm: value })}
            format={(value) => `${Math.round(value)} BPM`}
            resets={[120]}
            title="Drives GPhas1 (one saw cycle per beat)"
          />
        </div>

        {lfoSection('lfo1', 'LFO 1')}
        {lfoSection('lfo2', 'LFO 2')}

        <div className="flex flex-col gap-2 rounded-[var(--radius-ui)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)]/40 p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--text-muted)]">
              Envelope
            </span>
            <span className="tabular text-xs text-[color:var(--text-primary)]">
              {formatBipolar(values.env2)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <SliderRow
              label="Attack"
              value={config.env.attackSec}
              min={0}
              max={2}
              step={0.01}
              onChange={(value) => onChange({ ...config, env: { ...config.env, attackSec: value } })}
              format={seconds}
              resets={[0]}
            />
            <SliderRow
              label="Decay"
              value={config.env.decaySec}
              min={0}
              max={2}
              step={0.01}
              onChange={(value) => onChange({ ...config, env: { ...config.env, decaySec: value } })}
              format={seconds}
              resets={[0]}
            />
            <SliderRow
              label="Sustain"
              value={config.env.sustainLevel}
              min={0}
              max={1}
              step={0.01}
              onChange={(value) =>
                onChange({ ...config, env: { ...config.env, sustainLevel: value } })
              }
              format={unit}
              resets={[0, 1]}
            />
            <SliderRow
              label="Release"
              value={config.env.releaseSec}
              min={0}
              max={3}
              step={0.01}
              onChange={(value) => onChange({ ...config, env: { ...config.env, releaseSec: value } })}
              format={seconds}
              resets={[0]}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <Toggle
              checked={config.env.bipolar}
              onChange={(checked) =>
                onChange({ ...config, env: { ...config.env, bipolar: checked } })
              }
              label="Bipolar"
            />
            <button
              type="button"
              onClick={() => onChange({ ...config, gate: !config.gate })}
              aria-pressed={config.gate}
              className={`rounded-[var(--radius-ui)] border px-2.5 py-1 text-[11px] font-medium ${
                config.gate
                  ? 'border-[color:var(--accent-primary)] bg-[color:var(--accent-primary)] text-[color:var(--accent-contrast)]'
                  : 'border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] text-[color:var(--text-muted)]'
              }`}
            >
              {config.gate ? 'Gate on' : 'Trigger gate'}
            </button>
          </div>
        </div>
      </div>
    </Panel>
  )
}
