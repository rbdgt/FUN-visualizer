// src/audio/preview.ts
/**
 * The audio preview: a single oscillator whose level and pitch follow a FUN output.
 *
 * This is the only module in the project that touches Web Audio; `src/engine` stays pure
 * (rule 3), and everything numeric lives in `mapping.ts` so it can be unit tested.
 *
 * Graph - safe by construction:
 *
 *   OscillatorNode -> BiquadFilterNode -> GainNode (0 while muted)
 *                  -> DynamicsCompressorNode -> destination
 *
 *  - The biquad is always present but transparent (`allpass`) unless the destination is the
 *    filter cutoff, so changing destination never rewires the graph mid-tone.
 *  - The context is created on the first `start()` (a user gesture), never at import time,
 *    so a freshly loaded page makes no noise and no autoplay warning appears.
 *  - The gain starts at 0 and only ever reaches `level`, so `level` is the loudness ceiling.
 *  - The compressor is a limiter of last resort for extreme or feedback FUN values.
 *  - Parameter changes use `setTargetAtTime`, so 20 ms latched steps do not click.
 */
import {
  MUTE_TAU_SEC,
  NOTE_TAU_SEC,
  SMOOTHING_TAU_SEC,
  DEFAULT_AUDIO_PREVIEW_SETTINGS,
  carrierFor,
  clampCarrier,
  clampCutoff,
  clampSettings,
  cutoffFor,
  detuneFor,
  gainFor,
} from './mapping'
import type { AudioPreviewSettings } from './mapping'

/** Ignore parameter changes smaller than this so a still signal schedules no automation. */
const EPSILON = 0.0005

/** Delay between the mute ramp and suspending an idle context, in ms. */
const SUSPEND_DELAY_MS = 150

export class AudioPreview {
  private context: AudioContext | null = null
  private oscillator: OscillatorNode | null = null
  private filter: BiquadFilterNode | null = null
  private gain: GainNode | null = null
  private limiter: DynamicsCompressorNode | null = null
  private settings: AudioPreviewSettings
  private running = false
  /** True while silenced because the tab is hidden; the graph itself keeps running. */
  private paused = false
  private suspendTimer: number | null = null
  private lastY = 0
  private lastGain = Number.NaN
  private lastDetune = Number.NaN
  private lastCutoff = Number.NaN
  private lastFrequency = Number.NaN
  /** A played note's frequency, when note input is following; null uses the Carrier setting. */
  private carrierOverride: number | null = null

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
    this.paused = false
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
    this.paused = false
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

  /**
   * Silence the preview without tearing the graph down — used while the tab is hidden.
   *
   * The context is deliberately left running: resuming it from a `visibilitychange`
   * handler would happen outside a user gesture, which some browsers refuse, and a silent
   * oscillator costs nothing. `update()` keeps recording `y` so `resume()` knows where to
   * return to.
   */
  pause(): void {
    if (!this.running || this.paused) return
    this.paused = true
    this.lastGain = Number.NaN
    const context = this.context
    const gain = this.gain
    if (!context || !gain) return
    const now = context.currentTime
    gain.gain.cancelScheduledValues(now)
    gain.gain.setTargetAtTime(0, now, MUTE_TAU_SEC)
  }

  /** Undo {@link pause}: restore the level the signal was last asking for. */
  resume(): void {
    if (!this.paused) return
    this.paused = false
    if (!this.running) return
    this.writeMaster()
  }

  /**
   * Sound a played note's pitch (`hz`), or return to the Carrier setting with `null`.
   *
   * Called when a note starts and stays latched afterwards - a released note keeps its pitch
   * through the release tail, so the last thing you played is the pitch you hear. The write
   * uses `NOTE_TAU_SEC` so the note sounds its own pitch immediately instead of gliding to it.
   * The value is clamped to a sane audio range, so an extreme MIDI note cannot ask for 0 Hz
   * or something above Nyquist.
   */
  setCarrierOverride(hz: number | null): void {
    const next = hz === null ? null : clampCarrier(hz)
    if (next === this.carrierOverride) return
    this.carrierOverride = next
    this.lastFrequency = Number.NaN
    this.writeFrequency(NOTE_TAU_SEC)
  }

  setSettings(settings: AudioPreviewSettings): void {
    const previous = this.settings
    this.settings = clampSettings(settings)
    if (this.oscillator && this.settings.waveform !== previous.waveform) {
      this.oscillator.type = this.settings.waveform
    }
    // Touching the Carrier slider deliberately hands pitch control back to it; a latched note
    // would otherwise leave the slider looking broken.
    if (this.settings.frequencyHz !== previous.frequencyHz) this.carrierOverride = null
    // Shape and resonance are user settings rather than modulated values, so they are applied
    // here and now — including while stopped, so the next `start()` picks them up.
    this.applyFilter()
    if (!this.running || this.paused) return
    // Level and carrier are re-asserted here so a slider move takes effect immediately
    // rather than on the next animation frame.
    this.writeMaster()
    this.writeFrequency()
  }

  /** Push one control value (a FUN slot's `y`) into the graph. Cheap and idempotent. */
  update(y: number): void {
    // `lastY` is recorded even while paused, so resuming restores the current signal level
    // rather than whatever was playing when the tab was hidden.
    this.lastY = y
    if (!this.running || this.paused) return
    const context = this.context
    const gain = this.gain
    if (!context || !gain) return

    const now = context.currentTime
    const { destination, drive } = this.settings

    // Only the active destination moves; the other two are parked at their base value.
    const target = gainFor(this.settings, y)
    if (!(Math.abs(target - this.lastGain) < EPSILON)) {
      gain.gain.setTargetAtTime(target, now, SMOOTHING_TAU_SEC)
      this.lastGain = target
    }

    const detune = destination === 'pitch' ? detuneFor(y, drive) : 0
    if (this.oscillator && !(Math.abs(detune - this.lastDetune) < EPSILON)) {
      this.oscillator.detune.setTargetAtTime(detune, now, SMOOTHING_TAU_SEC)
      this.lastDetune = detune
    }

    if (this.filter) {
      const cutoff =
        destination === 'cutoff'
          ? cutoffFor(this.settings.filterCutoffHz, y, drive)
          : clampCutoff(this.settings.filterCutoffHz)
      if (!(Math.abs(cutoff - this.lastCutoff) < EPSILON)) {
        this.filter.frequency.setTargetAtTime(cutoff, now, SMOOTHING_TAU_SEC)
        this.lastCutoff = cutoff
      }
    }
  }

  /** Tear the graph down; the instance is reusable afterwards (`start()` rebuilds it). */
  dispose(): void {
    this.running = false
    this.paused = false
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
    this.filter?.disconnect()
    this.gain?.disconnect()
    this.limiter?.disconnect()
    void this.context?.close()
    this.context = null
    this.oscillator = null
    this.filter = null
    this.gain = null
    this.limiter = null
    this.lastGain = Number.NaN
    this.lastDetune = Number.NaN
    this.lastCutoff = Number.NaN
    this.lastFrequency = Number.NaN
    this.carrierOverride = null
  }

  private writeMaster(): void {
    const context = this.context
    const gain = this.gain
    if (!context || !gain) return
    const target = gainFor(this.settings, this.lastY)
    gain.gain.setTargetAtTime(target, context.currentTime, SMOOTHING_TAU_SEC)
    this.lastGain = target
  }

  /**
   * Mirror the user's filter settings onto the biquad: shape and resonance.
   *
   * `allpass` is the bypass: flat magnitude, no rewiring, no click. The resting corner is
   * written per frame by `update()`.
   */
  private applyFilter(): void {
    const filter = this.filter
    if (!filter) return
    const { destination, filterType, filterQ } = this.settings
    filter.type = destination === 'cutoff' ? filterType : 'allpass'
    filter.Q.value = filterQ
  }

  private writeFrequency(tau: number = SMOOTHING_TAU_SEC): void {
    const context = this.context
    const oscillator = this.oscillator
    if (!context || !oscillator) return
    const target = carrierFor(this.settings, this.carrierOverride)
    if (Math.abs(target - this.lastFrequency) < EPSILON) return
    oscillator.frequency.setTargetAtTime(target, context.currentTime, tau)
    this.lastFrequency = target
  }

  private build(): boolean {
    if (!AudioPreview.isSupported()) return false
    try {
      // Taken from `window` rather than the bare global so a stubbed environment (tests,
      // embedded webviews) can supply its own implementation.
      const AudioContextCtor = window.AudioContext
      const context = new AudioContextCtor({ latencyHint: 'interactive' })
      const oscillator = context.createOscillator()
      const filter = context.createBiquadFilter()
      const gain = context.createGain()
      const limiter = context.createDynamicsCompressor()

      oscillator.type = this.settings.waveform
      oscillator.frequency.value = carrierFor(this.settings, this.carrierOverride)
      filter.frequency.value = clampCutoff(this.settings.filterCutoffHz)
      // Silent until the first update() writes a level, so a slow first frame stays quiet.
      gain.gain.value = 0

      limiter.threshold.value = -12
      limiter.knee.value = 6
      limiter.ratio.value = 12
      limiter.attack.value = 0.003
      limiter.release.value = 0.25

      oscillator.connect(filter)
      filter.connect(gain)
      gain.connect(limiter)
      limiter.connect(context.destination)
      oscillator.start()

      this.context = context
      this.oscillator = oscillator
      this.filter = filter
      this.gain = gain
      this.limiter = limiter
      this.applyFilter()
      return true
    } catch {
      // Autoplay policy, an exhausted device list, or no Web Audio at all.
      return false
    }
  }
}
