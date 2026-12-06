import { describe, expect, it } from 'vitest'
import { DEFAULT_SLOT_CONFIGS } from '../funCatalog'
import {
  PATCH_FORMAT,
  PATCH_VERSION,
  parsePatch,
  patchFileName,
  serializePatch,
  validateSlots,
  validateSources,
} from '../patchFile'
import type { Patch } from '../patchFile'
import { PRESETS } from '../presets'
import { createSourcesConfig } from '../sources'

const patch = (): Patch => ({
  name: 'Feedback Oscillator',
  slots: DEFAULT_SLOT_CONFIGS.map((slot) => ({ ...slot })),
  sources: createSourcesConfig({ manualA: 0.5, tempoBpm: 90 }),
  presetId: 'feedback-oscillator',
})

describe('patch files', () => {
  it('round-trips a patch through JSON', () => {
    const original = patch()
    const parsed = parsePatch(serializePatch(original))

    expect(parsed).not.toBeNull()
    expect(parsed?.name).toBe(original.name)
    expect(parsed?.presetId).toBe(original.presetId)
    expect(parsed?.slots).toEqual(original.slots)
    expect(parsed?.sources.manualA).toBeCloseTo(0.5, 6)
    expect(parsed?.sources.tempoBpm).toBe(90)
  })

  it('round-trips every built-in preset', () => {
    for (const preset of PRESETS) {
      const candidate: Patch = {
        name: preset.name,
        slots: preset.slots.map((slot) => ({ ...slot })),
        sources: preset.sources,
        presetId: preset.id,
      }
      const parsed = parsePatch(serializePatch(candidate))
      expect(parsed, preset.id).not.toBeNull()
      expect(parsed?.slots, preset.id).toEqual(preset.slots)
    }
  })

  it('rejects files it cannot trust', () => {
    const good = JSON.parse(serializePatch(patch()))

    expect(parsePatch('not json at all')).toBeNull()
    expect(parsePatch('{}')).toBeNull()
    expect(parsePatch(JSON.stringify({ ...good, format: 'something-else' }))).toBeNull()
    expect(parsePatch(JSON.stringify({ ...good, version: PATCH_VERSION + 1 }))).toBeNull()

    // Unknown equation id.
    const badEquation = structuredClone(good)
    badEquation.slots[0].equationId = 'not_an_equation'
    expect(parsePatch(JSON.stringify(badEquation))).toBeNull()

    // Unknown source id.
    const badSource = structuredClone(good)
    badSource.slots[1].inputA = 'noise'
    expect(parsePatch(JSON.stringify(badSource))).toBeNull()

    // Missing slot.
    const missingSlot = structuredClone(good)
    missingSlot.slots.pop()
    expect(parsePatch(JSON.stringify(missingSlot))).toBeNull()

    // Duplicated slot id.
    const duplicateSlot = structuredClone(good)
    duplicateSlot.slots[1].id = duplicateSlot.slots[0].id
    expect(parsePatch(JSON.stringify(duplicateSlot))).toBeNull()

    // Truncated sources block.
    const badSources = structuredClone(good)
    delete badSources.sources.env
    expect(parsePatch(JSON.stringify(badSources))).toBeNull()
  })

  it('validates slots and sources independently', () => {
    expect(validateSlots(DEFAULT_SLOT_CONFIGS)).toHaveLength(4)
    expect(validateSlots([])).toBeNull()
    expect(validateSlots('nope')).toBeNull()
    expect(validateSources(createSourcesConfig())).not.toBeNull()
    expect(validateSources({ manualA: 0 })).toBeNull()
  })

  it('defaults velocity for patches saved before it existed', () => {
    const legacy = JSON.parse(serializePatch(patch()))
    delete legacy.sources.velocity
    expect(parsePatch(JSON.stringify(legacy))?.sources.velocity).toBe(1)
  })

  it('clamps a hostile velocity', () => {
    const hostile = JSON.parse(serializePatch(patch()))
    hostile.sources.velocity = 42
    expect(parsePatch(JSON.stringify(hostile))?.sources.velocity).toBe(1)

    const negative = JSON.parse(serializePatch(patch()))
    negative.sources.velocity = -3
    expect(parsePatch(JSON.stringify(negative))?.sources.velocity).toBe(0)
  })

  it('derives a readable file name', () => {
    expect(patchFileName({ ...patch(), name: 'Feedback Oscillator' })).toBe(
      'fun-patch-feedback-oscillator.json',
    )
    expect(patchFileName({ ...patch(), name: '  ???  ' })).toBe('fun-patch-untitled.json')
  })

  it('stamps the format marker', () => {
    const text = serializePatch(patch())
    expect(text).toContain(PATCH_FORMAT)
    expect(text).toContain(`"version": ${PATCH_VERSION}`)
  })
})
