// src/audio/preview.ts
/**
 * The audio preview: a single oscillator whose level and pitch follow a FUN output.
 *
 * This is the only module in the project that touches Web Audio; `src/engine` stays pure
 * (rule 3), and everything numeric lives in `mapping.ts` so it can be unit tested.
 *
 * Graph - safe by construction:
 *
 *   OscillatorNode -> GainNode (0 while muted) -> DynamicsCompressorNode -> destination
 *
 *  - The context is created on the first `start()` (a user gesture), never at import time,
 *    so a freshly loaded page makes no noise and no autoplay warning appears.
 *  - The gain starts at 0 and only ever reaches `level * (y + 1) / 2`, i.e. at most 1.
 *  - The compressor is a limiter of last resort for extreme or feedback FUN values.
 *  - Parameter changes use `setTargetAtTime`, so 20 ms latched steps do not click.
 */
import {
  DEFAULT_AUDIO_PREVIEW_SETTINGS,
  MUTE_TAU_SEC,
  SMOOTHING_TAU_SEC,
  amplitudeFor,
  clampSettings,
  detuneFor,
} from './mapping'
import type { AudioPreviewSettings } from './mapping'

/** Ignore parameter changes smaller than this so a still signal schedules no automation. */
const EPSILON = 0.0005

/** Delay between the mute ramp and suspending an idle context, in ms. */
const SUSPEND_DELAY_MS = 150

export class AudioPreview {
  private context: AudioContext | null = null
  private oscillator: OscillatorNode | null = null
  private gain: GainNode | null = null
  private limiter: DynamicsCompressorNode | null = null
  private settings: AudioPreviewSettings
  private running = false
  private suspendTimer: number | null = null
  private lastY = 0
  private lastGain = Number.NaN
  private lastDetune = Number.NaN
  private lastFrequency = Number.NaN

  constructor(settings: AudioPreviewSettings = DEFAULT_AUDIO_PREVIEW_SETTINGS) {
    this.settings = clampSettings(settings)
  }

  /** False in Node, in SSR and in any browser that refuses to expose Web Audio. */
  static isSupported(): boolean {
    if (typeof window === 'undefined') return false
    return typeof window.AudioContext === 'function'
  }

  get isRunning(): boolean {
    return this.running
  }


  /** Open (or resume) the audio graph. Returns false when Web Audio is unavailable. */
  start(settings?: AudioPreviewSettings): boolean {
    if (settings) this.setSettings(settings)
    if (!this.context && !this.build()) return false
    const context = this.context
    if (!context) return false

    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer)
      this.suspendTimer = null
    }
    // Browsers hand back a suspended context until a gesture resumes it; this call is
    // inside the click handler that toggled the preview on, so it is allowed.
    void context.resume()

    this.running = true
    // Force the first `update()` to write every parameter instead of treating it as a no-op.
    this.lastGain = Number.NaN
    this.lastDetune = Number.NaN
    this.lastFrequency = Number.NaN
    // Settings can have been edited while the preview was off, so re-assert level and
    // carrier here rather than assuming the graph still matches them.
    this.writeMaster()
    this.writeFrequency()
    this.update(this.lastY)
    return true
  }

  /** Ramp to silence, then park the context once the ramp has finished. */
  stop(): void {
    if (!this.running) return
    this.running = false
    this.lastGain = Number.NaN
    const context = this.context
    const gain = this.gain
    if (!context || !gain) return

    const now = context.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(0, now, MUTE_TAU_SEC)

    if (this.suspendTimer !== null) window.clearTimeout(this.suspendTimer)
    this.suspendTimer = window.setTimeout(() => {
      this.suspendTimer = null
      // A restart during the ramp clears this timer, so `running` can only be false here.
      if (!this.running && this.context?.state === 'running') void this.context.suspend()
    }, SUSPEND_DELAY_MS)
  }

  setSettings(settings: AudioPreviewSettings): void {
    const previous = this.settings
    this.settings = clampSettings(settings)
    if (this.oscillator && this.settings.waveform !== previous.waveform) {
      this.oscillator.type = this.settings.waveform
    }
    if (!this.running) return
    // Level and carrier changes are applied immediately; per-frame `update()` keeps the
    // signal-driven part smooth.
    this.writeMaster()
    this.writeFrequency()
  }

  /** Push one control value (a FUN slot's `y`) into the graph. Cheap and idempotent. */
  update(y: number): void {
    this.lastY = y
    if (!this.running) return
    const context = this.context
    const gain = this.gain
    if (!context || !gain) return

    const now = context.currentTime
    const target = amplitudeFor(y, this.settings.level)
    if (!(Math.abs(target - this.lastGain) < EPSILON)) {
      gain.gain.setTargetAtTime(target, now, SMOOTHING_TAU_SEC)
      this.lastGain = target
    }

    const detune = detuneFor(y, this.settings.depthCents)
    if (this.oscillator && !(Math.abs(detune - this.lastDetune) < EPSILON)) {
      this.oscillator.detune.setTargetAtTime(detune, now, SMOOTHING_TAU_SEC)
      this.lastDetune = detune
    }
  }

  /** Tear the graph down; the instance is reusable afterwards (`start()` rebuilds it). */
  dispose(): void {
    this.running = false
    if (this.suspendTimer !== null) {
      window.clearTimeout(this.suspendTimer)
      this.suspendTimer = null
    }
    try {
      this.oscillator?.stop()
    } catch {
      // Already stopped - nothing to unwind.
    }
    this.oscillator?.disconnect()
    this.gain?.disconnect()
    this.limiter?.disconnect()
    void this.context?.close()
    this.context = null
    this.oscillator = null
    this.gain = null
    this.limiter = null
    this.lastGain = Number.NaN
    this.lastDetune = Number.NaN
    this.lastFrequency = Number.NaN
  }

  private writeMaster(): void {
    const context = this.context
    const gain = this.gain
    if (!context || !gain) return
    const target = amplitudeFor(this.lastY, this.settings.level)
    gain.gain.setTargetAtTime(target, context.currentTime, SMOOTHING_TAU_SEC)
    this.lastGain = target
  }

  private writeFrequency(): void {
    const context = this.context
    const oscillator = this.oscillator
    if (!context || !oscillator) return
    if (Math.abs(this.settings.frequencyHz - this.lastFrequency) < EPSILON) return
    oscillator.frequency.setTargetAtTime(
      this.settings.frequencyHz,
      context.currentTime,
      SMOOTHING_TAU_SEC,
    )
    this.lastFrequency = this.settings.frequencyHz
  }

  private build(): boolean {
    if (!AudioPreview.isSupported()) return false
    try {
      // Taken from `window` rather than the bare global so a stubbed environment (tests,
      // embedded webviews) can supply its own implementation.
      const AudioContextCtor = window.AudioContext
      const context = new AudioContextCtor({ latencyHint: 'interactive' })
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const limiter = context.createDynamicsCompressor()

      oscillator.type = this.settings.waveform
      oscillator.frequency.value = this.settings.frequencyHz
      // Silent until the first update() writes a level, so a slow first frame stays quiet.
      gain.gain.value = 0

      limiter.threshold.value = -12
      limiter.knee.value = 6
      limiter.ratio.value = 12
      limiter.attack.value = 0.003
      limiter.release.value = 0.25

      oscillator.connect(gain)
      gain.connect(limiter)
      limiter.connect(context.destination)
      oscillator.start()

      this.context = context
      this.oscillator = oscillator
      this.gain = gain
      this.limiter = limiter
      return true
    } catch {
      // Autoplay policy, an exhausted device list, or no Web Audio at all.
      return false
    }
  }
}
