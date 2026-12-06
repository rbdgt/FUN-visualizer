import { describe, expect, it } from 'vitest'
import { FUN_EQUATION_MAP } from '../funCatalog'
import { PRESETS } from '../presets'
import { SIGNAL_SOURCE_MAP } from '../synthModels'
import { SLOT_IDS } from '../engine'

describe('presets', () => {
  it('only reference real equations and real sources', () => {
    for (const preset of PRESETS) {
      expect(preset.slots, preset.id).toHaveLength(4)
      expect(preset.slots.map((slot) => slot.id)).toEqual(SLOT_IDS)
      for (const slot of preset.slots) {
        expect(FUN_EQUATION_MAP.has(slot.equationId), `${preset.id}/${slot.id}`).toBe(true)
        expect(SIGNAL_SOURCE_MAP.has(slot.inputA), `${preset.id}/${slot.id} inputA`).toBe(true)
        expect(SIGNAL_SOURCE_MAP.has(slot.inputB), `${preset.id}/${slot.id} inputB`).toBe(true)
      }
      expect(preset.name.length, preset.id).toBeGreaterThan(0)
      expect(preset.description.length, preset.id).toBeGreaterThan(0)
    }
  })

  it('has unique ids', () => {
    const ids = PRESETS.map((preset) => preset.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
