// src/engine/patchFile.ts
/**
 * Patch serialisation: the shape written to localStorage and to exported `.json` files.
 *
 * Parsing is deliberately strict - a patch that references an equation or a source which
 * no longer exists is rejected instead of silently producing a broken engine configuration.
 */
import { FUN_EQUATION_MAP } from './funCatalog'
import { SIGNAL_SOURCE_MAP } from './synthModels'
import type { FunSlotConfig, FunSlotId, SourcesConfig } from './types'

export const PATCH_FORMAT = 'fun-visualizer-patch'
export const PATCH_VERSION = 1

export interface Patch {
  name: string
  slots: FunSlotConfig[]
  sources: SourcesConfig
  presetId: string
}

const SLOT_IDS: FunSlotId[] = ['fun1', 'fun2', 'fun3', 'fun4']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** Accept only four slots with known ids, equations and sources. */
export function validateSlots(value: unknown): FunSlotConfig[] | null {
  if (!Array.isArray(value)) return null

  const slots: FunSlotConfig[] = []
  for (const entry of value) {
    if (!isRecord(entry)) return null
    const { id, equationId, inputA, inputB } = entry
    if (typeof id !== 'string' || !SLOT_IDS.includes(id as FunSlotId)) return null
    if (typeof equationId !== 'string' || !FUN_EQUATION_MAP.has(equationId)) return null
    if (typeof inputA !== 'string' || !SIGNAL_SOURCE_MAP.has(inputA)) return null
    if (typeof inputB !== 'string' || !SIGNAL_SOURCE_MAP.has(inputB)) return null
    slots.push({
      id: id as FunSlotId,
      equationId: equationId as FunSlotConfig['equationId'],
      inputA: inputA as FunSlotConfig['inputA'],
      inputB: inputB as FunSlotConfig['inputB'],
    })
  }

  if (slots.length !== SLOT_IDS.length) return null
  if (new Set(slots.map((slot) => slot.id)).size !== SLOT_IDS.length) return null
  return slots
}

/** Accept a sources block whose every field the engine actually reads. */
export function validateSources(value: unknown): SourcesConfig | null {
  if (!isRecord(value)) return null
  const { manualA, manualB, controllers, lfo1, lfo2, env, gate, tempoBpm } = value

  if (!isFiniteNumber(manualA) || !isFiniteNumber(manualB)) return null
  if (typeof gate !== 'boolean' || !isFiniteNumber(tempoBpm)) return null

  if (!isRecord(controllers)) return null
  const controllerKeys = ['pwheel', 'mwheel', 'mpress', 'data', 'foot'] as const
  for (const key of controllerKeys) {
    if (!isFiniteNumber(controllers[key])) return null
  }

  for (const lfo of [lfo1, lfo2]) {
    if (!isRecord(lfo)) return null
    if (typeof lfo.waveform !== 'string') return null
    if (!isFiniteNumber(lfo.rateHz) || !isFiniteNumber(lfo.phaseOffset)) return null
    if (typeof lfo.bipolar !== 'boolean') return null
  }

  if (!isRecord(env)) return null
  for (const key of ['attackSec', 'decaySec', 'sustainLevel', 'releaseSec'] as const) {
    if (!isFiniteNumber(env[key])) return null
  }
  if (typeof env.bipolar !== 'boolean') return null

  const parsed = value as unknown as SourcesConfig
  // Patches saved before velocity existed keep working at full velocity.
  const velocity = isFiniteNumber(value.velocity) ? Math.min(1, Math.max(0, value.velocity)) : 1
  return { ...parsed, velocity }
}

export function serializePatch(patch: Patch): string {
  const file = { format: PATCH_FORMAT, version: PATCH_VERSION, ...patch }
  return `${JSON.stringify(file, null, 2)}\n`
}

export function parsePatch(text: string): Patch | null {
  try {
    const parsed = JSON.parse(text) as unknown
    if (!isRecord(parsed)) return null
    if (parsed.format !== PATCH_FORMAT) return null
    if (!isFiniteNumber(parsed.version) || parsed.version > PATCH_VERSION) return null

    const slots = validateSlots(parsed.slots)
    const sources = validateSources(parsed.sources)
    if (!slots || !sources) return null

    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : 'Imported patch',
      slots,
      sources,
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : 'custom',
    }
  } catch {
    return null
  }
}

/** File name for an exported patch, e.g. "fun-patch-feedback-oscillator.json". */
export function patchFileName(patch: Patch): string {
  const slug = patch.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return `fun-patch-${slug || 'untitled'}.json`
}
