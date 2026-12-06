// src/engine/funCatalog.ts
/**
 * Joins the transcribed FUN metadata (`funDefinitions.ts`) with the pure math
 * (`funEquations.ts`) into the single source of truth both the UI and the tests use.
 */
import type {
  FunCategory,
  FunDefinition,
  FunDefinitionBase,
  FunSlotConfig,
  SynthModelId,
} from './types'
import { FUN_DEFINITIONS } from './funDefinitions'
import { FUN_IMPLEMENTATIONS } from './funEquations'

function withImplementation(definition: FunDefinitionBase): FunDefinition {
  const evaluate = FUN_IMPLEMENTATIONS[definition.id]
  if (!evaluate) {
    throw new Error(`FUN equation "${definition.id}" has metadata but no implementation`)
  }
  return { ...definition, evaluate }
}

export const FUN_EQUATIONS: FunDefinition[] = FUN_DEFINITIONS.map(withImplementation)

export const FUN_EQUATION_MAP: Map<string, FunDefinition> = new Map(
  FUN_EQUATIONS.map((definition) => [definition.id, definition]),
)

export function getFunEquation(id: string): FunDefinition | undefined {
  return FUN_EQUATION_MAP.get(id)
}

/** Presentation order of the equation groups, following chapter 16. */
export const FUN_CATEGORY_ORDER: FunCategory[] = [
  'sums',
  'multipliers',
  'rectify',
  'compare',
  'quantize',
  'filters',
  'weighted-difference',
  'recursive',
  'trig',
  'warp',
  'logic',
  'ramp-lfo',
  'chaotic-lfo',
  'sample-track',
  'diode',
]

export const FUN_CATEGORY_LABELS: Record<FunCategory, string> = {
  sums: 'Sums & Differences',
  multipliers: 'Multipliers',
  rectify: 'Rectified',
  compare: 'Compare',
  quantize: 'Quantizer',
  filters: 'Filters',
  'weighted-difference': 'Weighted Difference',
  recursive: 'Recursive (uses y)',
  trig: 'Trigonometric',
  warp: 'Warp',
  logic: 'Logic',
  'ramp-lfo': 'Sawtooth LFOs',
  'chaotic-lfo': 'Chaotic LFOs',
  'sample-track': 'Sample & Track',
  diode: 'Diode',
}

/** Equations confirmed to exist on the given instrument, in chapter-16 order. */
export function getEquationsForModel(model: SynthModelId): FunDefinition[] {
  return FUN_EQUATIONS.filter((definition) => definition.models.includes(model))
}

export interface FunCategoryGroup {
  category: FunCategory
  label: string
  equations: FunDefinition[]
}

/** Group a list of equations for the picker's <optgroup>s. */
export function groupEquationsByCategory(
  equations: FunDefinition[] = FUN_EQUATIONS,
): FunCategoryGroup[] {
  return FUN_CATEGORY_ORDER.map((category) => ({
    category,
    label: FUN_CATEGORY_LABELS[category],
    equations: equations.filter((equation) => equation.category === category),
  })).filter((group) => group.equations.length > 0)
}

/**
 * Default patch: a short chain that demonstrates the evaluation order, since FUN2 reads
 * FUN1's previous output, FUN3 filters FUN2, and FUN4 feeds FUN3 back into itself.
 */
export const DEFAULT_SLOT_CONFIGS: FunSlotConfig[] = [
  { id: 'fun1', inputA: 'manualA', inputB: 'manualB', equationId: 'a_plus_b' },
  { id: 'fun2', inputA: 'fun1', inputB: 'manualB', equationId: 'a_times_b' },
  { id: 'fun3', inputA: 'manualA', inputB: 'fun2', equationId: 'lowpass_f_a_b' },
  { id: 'fun4', inputA: 'manualB', inputB: 'fun3', equationId: 'a_b_minus_y' },
]
