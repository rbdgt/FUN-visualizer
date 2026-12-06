import type { SlotReadout } from '../engine/engine'
import { SLOT_IDS } from '../engine/engine'
import type { FunEquationId, FunSlotConfig, FunSlotId, SignalSourceId } from '../engine/types'
import { FunCard } from './FunCard'

const SLOT_ACCENTS: Record<FunSlotId, string> = {
  fun1: 'var(--trace-fun1)',
  fun2: 'var(--trace-fun2)',
  fun3: 'var(--trace-fun3)',
  fun4: 'var(--trace-fun4)',
}

interface FunRackProps {
  slots: FunSlotConfig[]
  readouts: Record<FunSlotId, SlotReadout>
  onEquationChange: (slotId: FunSlotId, equationId: FunEquationId) => void
  onInputChange: (slotId: FunSlotId, which: 'a' | 'b', source: SignalSourceId) => void
}

export function FunRack({ slots, readouts, onEquationChange, onInputChange }: FunRackProps) {
  return (
    <section className="grid gap-3 sm:grid-cols-2">
      {SLOT_IDS.map((slotId) => {
        const slot = slots.find((candidate) => candidate.id === slotId)
        if (!slot) return null
        return (
          <FunCard
            key={slotId}
            slot={slot}
            readout={readouts[slotId]}
            accent={SLOT_ACCENTS[slotId]}
            onEquationChange={(equationId) => onEquationChange(slotId, equationId)}
            onInputChange={(which, source) => onInputChange(slotId, which, source)}
          />
        )
      })}
    </section>
  )
}
