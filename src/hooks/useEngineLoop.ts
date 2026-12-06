import { useEffect, useRef } from 'react'
import type { FunEngine } from '../engine/engine'

/**
 * Drives the engine from requestAnimationFrame.
 *
 * The engine owns its own fixed 1 ms clock; the frame delta is only used to decide how
 * many whole ticks to run, so a 60 Hz, 120 Hz or 144 Hz display all produce the same
 * signal. The draw callback is kept in a ref so changing it never restarts the loop.
 */
export function useEngineLoop(engine: FunEngine, draw: (engine: FunEngine) => void): void {
  const drawRef = useRef(draw)

  useEffect(() => {
    drawRef.current = draw
  }, [draw])

  useEffect(() => {
    let frameId = 0
    let last = performance.now()

    const frame = (now: number) => {
      const delta = now - last
      last = now
      engine.advance(delta)
      drawRef.current(engine)
      frameId = requestAnimationFrame(frame)
    }

    frameId = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(frameId)
  }, [engine])
}
