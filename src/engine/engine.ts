// src/engine/engine.ts
/**
 * The FUN engine: a deterministic fixed-rate evaluator for the four FUN slots.
 *
 * Timing (from K25 Performance Guide ch.16):
 *  - The engine ticks every 1 ms so the scope and the sawtooth LFOs have fine resolution.
 *  - FUN outputs ("y") are latched every 20th tick, because the hardware states that
 *    "every 20 milliseconds, the K2500 takes the current value of y, runs the equation".
 *  - The six sawtooth-LFO equations are the exception: they advance every tick, matching
 *    the hardware's audio-rate LFO whose frequency is only latched at the control rate.
 *
 * Evaluation order: FUN1 -> FUN4 (p.16-16). A FUN used as another FUN's input is read at
 * its value from before the current control tick, except when the referenced FUN is
 * earlier in the chain and has already been evaluated - exactly the hardware behaviour,
 * where routing FUN2 into FUN1 costs one evaluation cycle of delay.
 *
 * Pure: no React, DOM or Web Audio imports.
 */
import type {
  FixedSourceId,
  FunEquationId,
  FunEvalContext,
  FunSlotConfig,
  FunSlotId,
  FunState,
  SignalSourceId,
  SourceState,
  SourceValues,
  SourcesConfig,
} from './types'
import {
  CONTROL_DIVIDER,
  CONTROL_DT,
  MAX_TICKS_PER_FRAME,
  TICK_DT,
  TICK_MS,
  TRACE_CAPACITY,
} from './constants'
import { clampBipolar, createFunState } from './math'
import { DEFAULT_SLOT_CONFIGS, FUN_EQUATION_MAP } from './funCatalog'
import { createSourceState, createSourcesConfig, tickSources } from './sources'
import { sourcePolarity } from './synthModels'

export const SLOT_IDS: FunSlotId[] = ['fun1', 'fun2', 'fun3', 'fun4']

const SLOT_INDEX: Record<FunSlotId, number> = { fun1: 0, fun2: 1, fun3: 2, fun4: 3 }

export type TraceChannel = 'a' | 'b' | 'y'

/** Preallocated ring buffers per channel; never stored in React state. */
export interface TraceBuffers {
  capacity: number
  a: Record<FunSlotId, Float32Array>
  b: Record<FunSlotId, Float32Array>
  y: Record<FunSlotId, Float32Array>
}

export interface SlotReadout {
  a: number
  b: number
  y: number
  equationId: FunEquationId
}

/** Cheap immutable view of the engine for the UI's numeric readouts. */
export interface EngineSnapshot {
  tickCount: number
  frozen: boolean
  slots: Record<FunSlotId, SlotReadout>
  sources: SourceValues
}

function slotRecord<T>(factory: (id: FunSlotId) => T): Record<FunSlotId, T> {
  return {
    fun1: factory('fun1'),
    fun2: factory('fun2'),
    fun3: factory('fun3'),
    fun4: factory('fun4'),
  }
}

function createTraceBuffers(capacity: number): TraceBuffers {
  return {
    capacity,
    a: slotRecord(() => new Float32Array(capacity)),
    b: slotRecord(() => new Float32Array(capacity)),
    y: slotRecord(() => new Float32Array(capacity)),
  }
}

function isSlotId(id: SignalSourceId): id is FunSlotId {
  return id === 'fun1' || id === 'fun2' || id === 'fun3' || id === 'fun4'
}

function makeContext(inputA: SignalSourceId, inputB: SignalSourceId): FunEvalContext {
  return { aPolarity: sourcePolarity(inputA), bPolarity: sourcePolarity(inputB) }
}

export class FunEngine {
  slots: Record<FunSlotId, FunSlotConfig>
  sources: SourcesConfig
  sourceState: SourceState
  sourceValues: SourceValues
  funStates: Record<FunSlotId, FunState>
  funContexts: Record<FunSlotId, FunEvalContext>
  outputs: Record<FunSlotId, number>
  last: Record<FunSlotId, SlotReadout>
  trace: TraceBuffers
  writeIndex: number
  samplesWritten: number
  tickCount: number
  accumulator: number
  frozen: boolean

  constructor(
    slotConfigs: FunSlotConfig[] = DEFAULT_SLOT_CONFIGS,
    sources: SourcesConfig = createSourcesConfig(),
  ) {
    this.slots = slotRecord((id) => {
      const found = slotConfigs.find((config) => config.id === id)
      return found ? { ...found } : { id, inputA: 'off', inputB: 'off', equationId: 'a_plus_b' }
    })
    this.sources = sources
    this.sourceState = createSourceState()
    this.sourceValues = tickSources(sources, this.sourceState, 0)
    this.funStates = slotRecord(() => createFunState())
    this.funContexts = slotRecord((id) => makeContext(this.slots[id].inputA, this.slots[id].inputB))
    this.outputs = slotRecord(() => 0)
    this.last = slotRecord((id) => ({ a: 0, b: 0, y: 0, equationId: this.slots[id].equationId }))
    this.trace = createTraceBuffers(TRACE_CAPACITY)
    this.writeIndex = 0
    this.samplesWritten = 0
    this.tickCount = 0
    this.accumulator = 0
    this.frozen = false
  }
  /**
   * Resolve one FUN input. FUN inputs read the referenced slot's output from before the
   * current control tick unless that slot is earlier in the chain and already evaluated.
   */
  resolveSource(
    id: SignalSourceId,
    previous: Record<FunSlotId, number>,
    slotIndex: number,
  ): number {
    if (isSlotId(id)) {
      return SLOT_INDEX[id] < slotIndex ? this.outputs[id] : previous[id]
    }
    return this.sourceValues[id as FixedSourceId]
  }

  /** Advance exactly one 1 ms tick. */
  tick(): void {
    this.tickCount += 1
    this.sourceValues = tickSources(this.sources, this.sourceState, TICK_DT)

    const previous = { ...this.outputs }
    const controlTick = this.tickCount % CONTROL_DIVIDER === 0
    const slotIndex = SLOT_INDEX

    for (const slotId of SLOT_IDS) {
      const slot = this.slots[slotId]
      const definition = FUN_EQUATION_MAP.get(slot.equationId)
      if (!definition) continue
      const perTick = definition.evaluationRate === 'tick'
      if (!perTick && !controlTick) continue

      const index = slotIndex[slotId]
      const a = this.resolveSource(slot.inputA, previous, index)
      const b = this.resolveSource(slot.inputB, previous, index)
      const state = this.funStates[slotId]
      const dt = perTick ? TICK_DT : CONTROL_DT
      const y = clampBipolar(definition.evaluate(a, b, state, dt, this.funContexts[slotId]))

      this.outputs[slotId] = y
      state.y = y
      state.prevA = a
      state.prevB = b

      const reading = this.last[slotId]
      reading.a = a
      reading.b = b
      reading.y = y
      reading.equationId = slot.equationId
    }

    this.recordFrame()
  }

  /** Write the current values into the ring buffers (one frame per tick). */
  recordFrame(): void {
    const index = this.writeIndex
    for (const slotId of SLOT_IDS) {
      const reading = this.last[slotId]
      this.trace.a[slotId][index] = reading.a
      this.trace.b[slotId][index] = reading.b
      this.trace.y[slotId][index] = reading.y
    }
    this.writeIndex = (index + 1) % this.trace.capacity
    this.samplesWritten += 1
  }

  /**
   * Advance the engine by a real-time delta in milliseconds, running whole 1 ms ticks.
   * Returns the number of ticks executed. Catch-up is capped so a backgrounded tab does
   * not produce a burst of thousands of ticks on return.
   */
  advance(realDtMs: number): number {
    if (this.frozen) return 0
    const dt = Number.isFinite(realDtMs) && realDtMs > 0 ? Math.min(realDtMs, 250) : 0
    this.accumulator += dt
    let ticks = 0
    while (this.accumulator >= TICK_MS && ticks < MAX_TICKS_PER_FRAME) {
      this.tick()
      this.accumulator -= TICK_MS
      ticks += 1
    }
    if (ticks >= MAX_TICKS_PER_FRAME) this.accumulator = 0
    return ticks
  }

  /** Copy the newest `count` samples of a channel, oldest first, for the canvas. */
  readTrace(slotId: FunSlotId, channel: TraceChannel, count: number = this.trace.capacity): Float32Array {
    const source = this.trace[channel][slotId]
    const capacity = this.trace.capacity
    const filled = Math.min(this.samplesWritten, capacity)
    const want = Math.max(0, Math.min(count, filled))
    const out = new Float32Array(want)
    if (want === 0) return out
    const base = this.samplesWritten >= capacity ? this.writeIndex : 0
    const start = base + (filled - want)
    for (let i = 0; i < want; i += 1) {
      out[i] = source[(start + i) % capacity]
    }
    return out
  }

  setSlotEquation(slotId: FunSlotId, equationId: FunEquationId): void {
    const slot = this.slots[slotId]
    if (slot.equationId === equationId) return
    slot.equationId = equationId
    // A different equation means different state semantics (y, phase, filter, latch):
    // start it clean so switching never inherits a stale ramp phase or held value.
    this.funStates[slotId] = createFunState()
    this.outputs[slotId] = 0
    const reading = this.last[slotId]
    reading.a = 0
    reading.b = 0
    reading.y = 0
    reading.equationId = equationId
  }

  setSlotInputs(slotId: FunSlotId, inputA: SignalSourceId, inputB: SignalSourceId): void {
    const slot = this.slots[slotId]
    slot.inputA = inputA
    slot.inputB = inputB
    this.funContexts[slotId] = makeContext(inputA, inputB)
  }

  setSourcesConfig(config: SourcesConfig): void {
    this.sources = config
  }

  setFrozen(frozen: boolean): void {
    this.frozen = frozen
    if (frozen) this.accumulator = 0
  }

  /** Clear all states and traces, keeping the current configuration. */
  reset(): void {
    this.sourceState = createSourceState()
    this.sourceValues = tickSources(this.sources, this.sourceState, 0)
    this.funStates = slotRecord(() => createFunState())
    this.outputs = slotRecord(() => 0)
    this.last = slotRecord((id) => ({ a: 0, b: 0, y: 0, equationId: this.slots[id].equationId }))
    this.trace = createTraceBuffers(TRACE_CAPACITY)
    this.writeIndex = 0
    this.samplesWritten = 0
    this.tickCount = 0
    this.accumulator = 0
  }

  snapshot(): EngineSnapshot {
    return {
      tickCount: this.tickCount,
      frozen: this.frozen,
      slots: slotRecord((id) => ({ ...this.last[id] })),
      sources: { ...this.sourceValues },
    }
  }
}
