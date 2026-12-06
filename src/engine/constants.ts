// src/engine/constants.ts
/**
 * Timing constants shared by the engine, the UI and the tests.
 *
 * The hardware evaluates a FUN every 20 ms ("Every 20 milliseconds, the K2500 takes the
 * current value of y, runs the equation, calculates a new value of y" - K25 Performance
 * Guide p.16-8). We keep a 1 ms engine tick so the scope has fine resolution and the
 * sawtooth LFOs stay smooth, and only latch FUN outputs every 20th tick.
 */
export const TICK_MS = 1
export const TICK_DT = TICK_MS / 1000

/** Hardware control interval: 20 ms. */
export const CONTROL_INTERVAL_MS = 20
export const CONTROL_DIVIDER = CONTROL_INTERVAL_MS / TICK_MS
export const CONTROL_DT = CONTROL_INTERVAL_MS / 1000

/** Samples kept per trace. 4096 ticks at 1 ms is a ~4 s window. */
export const TRACE_CAPACITY = 4096

/** Guard against runaway catch-up after the tab has been in the background. */
export const MAX_TICKS_PER_FRAME = 100
