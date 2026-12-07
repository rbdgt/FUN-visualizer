import { useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { formatBipolar } from '../engine/math'
import type { LfoConfig, LfoWaveform, SourceValues, SourcesConfig } from '../engine/types'
import { useIsNarrow } from '../hooks/useIsNarrow'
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

interface SourcesPanelProps {
  config: SourcesConfig
  values: SourceValues
  onChange: (config: SourcesConfig) => void
}

export function SourcesPanel({ config, values, onChange }: SourcesPanelProps) {
  // Momentary vs latched gate. Latch is a UI preference, so it lives here rather than in
  // the persisted engine configuration.
  const [latch, setLatch] = useState(false)
  // Panels only offer a collapse toggle in the stacked layout, where the page scrolls.
  const narrow = useIsNarrow()
  const [collapsed, setCollapsed] = useState(false)

  const patchLfo = (key: 'lfo1' | 'lfo2', patch: Partial<LfoConfig>) =>
    onChange({ ...config, [key]: { ...config[key], ...patch } })

  const setGate = (open: boolean) => onChange({ ...config, gate: open })

  const handleGateDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    setGate(latch ? !config.gate : true)
  }

  const handleGateUp = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (!latch) setGate(false)
  }

  const handleGateKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    event.preventDefault()
    if (event.repeat) return
    setGate(latch ? !config.gate : true)
  }

  const handleGateKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== ' ' && event.key !== 'Enter') return
    event.preventDefault()
    if (!latch) setGate(false)
  }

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
          value={lfo.waveform}
          ariaLabel={`${label} shape`}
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
          value={lfo.rateHz}
          min={RATE_MIN}
          max={RATE_MAX}
          step={0.01}
          scale="log"
          unit="Hz"
          decimals={2}
          onChange={(hz) => patchLfo(key, { rateHz: hz })}
          title="0.05 .. 20 Hz (hardware LFO range) - slide or type a value"
        />
        <SliderRow
          label="Phase"
          value={lfo.phaseOffset}
          min={0}
          max={1}
          step={0.01}
          onChange={(value) => patchLfo(key, { phaseOffset: value })}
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
    <Panel
      title="Sources"
      subtitle="Manual inputs, controllers, LFOs and envelope"
      collapsible={narrow}
      collapsed={collapsed}
      onToggleCollapsed={() => setCollapsed((current) => !current)}
    >
      {/* `@container`: the two-column groups below respond to this pane's width, not the viewport. */}
      <div className="@container flex flex-col gap-2">
        <div className="grid gap-2 @3xs:grid-cols-2">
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
        <div className="grid gap-2 @3xs:grid-cols-2">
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
            resets={[0, 1]}
          />
          <SliderRow
            label="Tempo"
            value={config.tempoBpm}
            min={20}
            max={300}
            step={1}
            onChange={(value) => onChange({ ...config, tempoBpm: value })}
            unit="BPM"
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
          <div className="grid gap-2 @3xs:grid-cols-2">
            <SliderRow
              label="A"
              ariaLabel="Attack"
              title="Attack time"
              value={config.env.attackSec}
              min={0}
              max={2}
              step={0.01}
              onChange={(value) => onChange({ ...config, env: { ...config.env, attackSec: value } })}
              unit="s"
              resets={[0]}
            />
            <SliderRow
              label="D"
              ariaLabel="Decay"
              title="Decay time"
              value={config.env.decaySec}
              min={0}
              max={2}
              step={0.01}
              onChange={(value) => onChange({ ...config, env: { ...config.env, decaySec: value } })}
              unit="s"
              resets={[0]}
            />
            <SliderRow
              label="S"
              ariaLabel="Sustain"
              title="Sustain level"
              value={config.env.sustainLevel}
              min={0}
              max={1}
              step={0.01}
              onChange={(value) =>
                onChange({ ...config, env: { ...config.env, sustainLevel: value } })
              }
              resets={[0, 1]}
            />
            <SliderRow
              label="R"
              ariaLabel="Release"
              title="Release time"
              value={config.env.releaseSec}
              min={0}
              max={3}
              step={0.01}
              onChange={(value) => onChange({ ...config, env: { ...config.env, releaseSec: value } })}
              unit="s"
              resets={[0]}
            />
          </div>
          <SliderRow
            label="Velocity"
            value={config.velocity}
            min={0}
            max={1}
            step={0.01}
            decimals={2}
            onChange={(value) => onChange({ ...config, velocity: value })}
            resets={[0.5, 1]}
            title="Note-on velocity: the envelope peaks here (MIDI 127 = +1.000) and it is a routable FUN source"
          />
          <div className="flex items-center gap-2">
            <Toggle
              checked={config.env.bipolar}
              onChange={(checked) =>
                onChange({ ...config, env: { ...config.env, bipolar: checked } })
              }
              label="Bipolar"
            />
            <Toggle checked={latch} onChange={setLatch} label="Latch" />
            <button
              type="button"
              aria-pressed={config.gate}
              onPointerDown={handleGateDown}
              onPointerUp={handleGateUp}
              onPointerCancel={handleGateUp}
              onLostPointerCapture={handleGateUp}
              onKeyDown={handleGateKeyDown}
              onKeyUp={handleGateKeyUp}
              onContextMenu={(event) => event.preventDefault()}
              title={
                latch
                  ? 'Click to toggle the gate (latched)'
                  : 'Hold to open the gate; release to close it'
              }
              className={`ml-auto min-w-24 touch-none select-none rounded-[var(--radius-ui)] border px-2.5 py-1 text-[11px] font-medium ${
                config.gate
                  ? 'border-[color:var(--accent-primary)] bg-[color:var(--accent-primary)] text-[color:var(--accent-contrast)]'
                  : 'border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] text-[color:var(--text-muted)]'
              }`}
            >
              {config.gate ? 'Gate open' : latch ? 'Toggle gate' : 'Hold to gate'}
            </button>
          </div>
        </div>
      </div>
    </Panel>
  )
}
