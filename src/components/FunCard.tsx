import type { SlotReadout } from '../engine/engine'
import { FUN_EQUATION_MAP, groupEquationsByCategory } from '../engine/funCatalog'
import { formatBipolar } from '../engine/math'
import { SIGNAL_SOURCES } from '../engine/synthModels'
import type { FunEquationId, FunSlotConfig, SignalSourceId } from '../engine/types'
import { Select } from './controls'

const EQUATION_GROUPS = groupEquationsByCategory()

function Readout({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex flex-col rounded-[calc(var(--radius-ui)/1.5)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-input)] px-1.5 py-1">
      <span className="text-[9px] uppercase tracking-wider" style={{ color }}>
        {label}
      </span>
      <span className="tabular text-[11px] text-[color:var(--text-primary)]">
        {formatBipolar(value)}
      </span>
    </div>
  )
}

interface FunCardProps {
  slot: FunSlotConfig
  readout: SlotReadout
  accent: string
  onEquationChange: (equationId: FunEquationId) => void
  onInputChange: (which: 'a' | 'b', source: SignalSourceId) => void
}

export function FunCard({ slot, readout, accent, onEquationChange, onInputChange }: FunCardProps) {
  const equation = FUN_EQUATION_MAP.get(slot.equationId)

  const sourceOptions = SIGNAL_SOURCES.map((source) => (
    <option key={source.id} value={source.id}>
      {source.label}
    </option>
  ))

  return (
    <article
      className="flex flex-col gap-2 rounded-[var(--radius-ui)] border border-[color:var(--border-subtle)] bg-[color:var(--bg-panel)] p-3"
      style={{ borderLeftColor: accent, borderLeftWidth: 3 }}
    >
      <header className="flex items-baseline gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[color:var(--text-primary)]">
          {slot.id.replace('fun', 'FUN ')}
        </h3>
        <span className="ml-auto text-[10px] text-[color:var(--text-muted)]">{equation?.name}</span>
      </header>

      <div className="grid grid-cols-2 gap-2">
        <Select
          label="Input A"
          value={slot.inputA}
          onChange={(value) => onInputChange('a', value as SignalSourceId)}
        >
          {sourceOptions}
        </Select>
        <Select
          label="Input B"
          value={slot.inputB}
          onChange={(value) => onInputChange('b', value as SignalSourceId)}
        >
          {sourceOptions}
        </Select>
      </div>

      <Select
        label="Function"
        value={slot.equationId}
        onChange={(value) => onEquationChange(value as FunEquationId)}
      >
        {EQUATION_GROUPS.map((group) => (
          <optgroup key={group.category} label={group.label}>
            {group.equations.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.label}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>

      <div className="grid grid-cols-3 gap-2">
        <Readout label="A" value={readout.a} color="var(--trace-a)" />
        <Readout label="B" value={readout.b} color="var(--trace-b)" />
        <Readout label="Y" value={readout.y} color={accent} />
      </div>

      {equation ? (
        <p
          className="text-[10px] leading-snug text-[color:var(--text-muted)]"
          title={`${equation.source}\n${equation.notes ?? equation.description}`}
        >
          {equation.description}
          {equation.precision === 'approximate' ? (
            <span className="ml-1 opacity-80">· approx</span>
          ) : null}
        </p>
      ) : null}
    </article>
  )
}
