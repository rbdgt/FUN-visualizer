import { afterEach, describe, expect, it } from 'vitest'
import {
  CARRIER_CEIL_HZ,
  CARRIER_FLOOR_HZ,
  DEFAULT_AUDIO_PREVIEW_SETTINGS,
  NOTE_TAU_SEC,
  PITCH_TRACK_MAX_CENTS,
  SMOOTHING_TAU_SEC,
  cutoffFor,
  gainFor,
} from '../mapping'
import { AudioPreview } from '../preview'

/**
 * Minimal stand-in for the Web Audio API.
 *
 * The preview touches the platform only through `window.AudioContext` and
 * `window.setTimeout`, so a handful of classes is enough to assert the graph it builds and
 * the automation it schedules.
 */
interface Automation {
  target: number
  time: number
  tau: number
}

class FakeParam {
  value: number
  targets: number[] = []
  /** Every scheduled change, so tests can assert the smoothing used. */
  automations: Automation[] = []

  constructor(value: number) {
    this.value = value
  }

  setTargetAtTime(target: number, time = 0, tau = 0): void {
    this.value = target
    this.targets.push(target)
    this.automations.push({ target, time, tau })
  }

  cancelScheduledValues(): void {
    this.targets = []
  }
}

class FakeNode {
  outputs: FakeNode[] = []

  connect(node: FakeNode): FakeNode {
    this.outputs.push(node)
    return node
  }

  disconnect(): void {
    this.outputs = []
  }
}

class FakeOscillator extends FakeNode {
  type: string = 'sine'
  frequency = new FakeParam(440)
  detune = new FakeParam(0)
  started = false
  stopped = false

  start(): void {
    this.started = true
  }

  stop(): void {
    this.stopped = true
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam(1)
}

class FakeBiquad extends FakeNode {
  type: string = 'lowpass'
  frequency = new FakeParam(350)
  Q = new FakeParam(1)
}

class FakeLimiter extends FakeNode {
  threshold = new FakeParam(-24)
  knee = new FakeParam(30)
  ratio = new FakeParam(12)
  attack = new FakeParam(0.003)
  release = new FakeParam(0.25)
}

class FakeContext {
  state = 'suspended'
  currentTime = 0
  destination = new FakeNode()
  oscillators: FakeOscillator[] = []
  biquads: FakeBiquad[] = []
  gains: FakeGain[] = []
  limiters: FakeLimiter[] = []
  closed = false

  createOscillator(): FakeOscillator {
    const oscillator = new FakeOscillator()
    this.oscillators.push(oscillator)
    return oscillator
  }

  createBiquadFilter(): FakeBiquad {
    const biquad = new FakeBiquad()
    this.biquads.push(biquad)
    return biquad
  }

  createGain(): FakeGain {
    const gain = new FakeGain()
    this.gains.push(gain)
    return gain
  }

  createDynamicsCompressor(): FakeLimiter {
    const limiter = new FakeLimiter()
    this.limiters.push(limiter)
    return limiter
  }

  resume(): Promise<void> {
    this.state = 'running'
    return Promise.resolve()
  }

  suspend(): Promise<void> {
    this.state = 'suspended'
    return Promise.resolve()
  }

  close(): Promise<void> {
    this.closed = true
    this.state = 'closed'
    return Promise.resolve()
  }
}

type Scope = { window?: unknown }

const contexts: FakeContext[] = []
const previews: AudioPreview[] = []

function installFakeAudio(): void {
  class TrackedContext extends FakeContext {
    constructor() {
      super()
      contexts.push(this)
    }
  }
  ;(globalThis as Scope).window = {
    AudioContext: TrackedContext,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
  }
}

function removeFakeAudio(): void {
  delete (globalThis as Scope).window
}

function createPreview(): AudioPreview {
  const preview = new AudioPreview(DEFAULT_AUDIO_PREVIEW_SETTINGS)
  previews.push(preview)
  return preview
}

afterEach(() => {
  for (const preview of previews.splice(0)) preview.dispose()
  contexts.length = 0
  removeFakeAudio()
})

describe('audio preview graph', () => {
  it('reports no Web Audio support and refuses to start', () => {
    removeFakeAudio()
    expect(AudioPreview.isSupported()).toBe(false)
    expect(createPreview().start()).toBe(false)
    expect(contexts).toHaveLength(0)
  })

  it('builds osc -> filter -> gain -> limiter -> destination only on start', () => {
    installFakeAudio()
    const preview = createPreview()
    expect(contexts).toHaveLength(0)

    expect(preview.start()).toBe(true)
    expect(preview.isRunning).toBe(true)

    const [context] = contexts
    const [oscillator] = context.oscillators
    const [biquad] = context.biquads
    const [gain] = context.gains
    const [limiter] = context.limiters
    expect(context.oscillators).toHaveLength(1)
    expect(oscillator.started).toBe(true)
    expect(oscillator.type).toBe(DEFAULT_AUDIO_PREVIEW_SETTINGS.waveform)
    expect(oscillator.frequency.value).toBe(DEFAULT_AUDIO_PREVIEW_SETTINGS.frequencyHz)
    expect(oscillator.outputs).toEqual([biquad])
    expect(biquad.outputs).toEqual([gain])
    expect(gain.outputs).toEqual([limiter])
    expect(limiter.outputs).toEqual([context.destination])
    // The biquad is transparent until the cutoff is the destination.
    expect(biquad.type).toBe('allpass')
    expect(biquad.Q.value).toBe(DEFAULT_AUDIO_PREVIEW_SETTINGS.filterQ)
    expect(biquad.frequency.value).toBe(DEFAULT_AUDIO_PREVIEW_SETTINGS.filterCutoffHz)
    // A limiter of last resort, per the engineering rules.
    expect(limiter.threshold.value).toBeLessThan(0)
    expect(limiter.ratio.value).toBeGreaterThan(1)
  })

  it('follows the control value with a gain that never exceeds the level', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [gain] = contexts[0].gains
    const level = DEFAULT_AUDIO_PREVIEW_SETTINGS.level

    preview.update(0)
    expect(gain.gain.value).toBeCloseTo(gainFor(DEFAULT_AUDIO_PREVIEW_SETTINGS, 0), 6)
    preview.update(1)
    expect(gain.gain.value).toBeCloseTo(level, 6)
    preview.update(-1)
    expect(gain.gain.value).toBe(0)
    // Out-of-range and non-finite values are sanitised, never passed straight through.
    preview.update(4)
    expect(gain.gain.value).toBeLessThanOrEqual(1)
    preview.update(Number.NaN)
    expect(Number.isFinite(gain.gain.value)).toBe(true)
  })

  it('drives only the destination parameter', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [context] = contexts
    const [oscillator] = context.oscillators
    const [biquad] = context.biquads
    const [gain] = context.gains
    const level = DEFAULT_AUDIO_PREVIEW_SETTINGS.level
    const base = DEFAULT_AUDIO_PREVIEW_SETTINGS.filterCutoffHz

    // level (the default): the gain follows y, carrier and corner stay at base.
    preview.update(1)
    expect(gain.gain.value).toBeCloseTo(level, 6)
    expect(oscillator.detune.value).toBe(0)
    expect(biquad.frequency.value).toBe(base)

    // pitch: the gain is steady, the carrier detunes.
    preview.setSettings({ ...DEFAULT_AUDIO_PREVIEW_SETTINGS, destination: 'pitch' })
    preview.update(1)
    expect(gain.gain.value).toBeCloseTo(level, 6)
    expect(oscillator.detune.value).toBeCloseTo(PITCH_TRACK_MAX_CENTS, 6)
    expect(biquad.frequency.value).toBe(base)

    // cutoff: the corner moves, gain and pitch are steady.
    preview.setSettings({ ...DEFAULT_AUDIO_PREVIEW_SETTINGS, destination: 'cutoff' })
    preview.update(1)
    expect(gain.gain.value).toBeCloseTo(level, 6)
    expect(oscillator.detune.value).toBe(0)
    expect(biquad.type).toBe('lowpass')
    expect(biquad.frequency.value).toBeCloseTo(
      cutoffFor(base, 1, DEFAULT_AUDIO_PREVIEW_SETTINGS.drive),
      6,
    )

    // Drive 0 parks whatever destination is selected.
    preview.setSettings({ ...DEFAULT_AUDIO_PREVIEW_SETTINGS, destination: 'cutoff', drive: 0 })
    preview.update(-1)
    expect(biquad.frequency.value).toBeCloseTo(base, 6)
  })

  it('keeps the biquad transparent unless the cutoff is the destination', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [biquad] = contexts[0].biquads

    // Bypass by shape, so the graph is never rewired mid-tone.
    expect(biquad.type).toBe('allpass')

    preview.setSettings({
      ...DEFAULT_AUDIO_PREVIEW_SETTINGS,
      destination: 'cutoff',
      filterType: 'highpass',
      filterQ: 4,
    })
    expect(biquad.type).toBe('highpass')
    expect(biquad.Q.value).toBe(4)

    preview.setSettings({ ...DEFAULT_AUDIO_PREVIEW_SETTINGS, destination: 'level' })
    expect(biquad.type).toBe('allpass')

    // Settings edited while stopped still reach the biquad.
    preview.stop()
    preview.setSettings({
      ...DEFAULT_AUDIO_PREVIEW_SETTINGS,
      destination: 'cutoff',
      filterType: 'bandpass',
    })
    expect(biquad.type).toBe('bandpass')
  })

  it('keeps a still signal off the automation queue', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [gain] = contexts[0].gains
    preview.update(0.25)
    const scheduled = gain.gain.targets.length
    preview.update(0.25)
    preview.update(0.25)
    expect(gain.gain.targets).toHaveLength(scheduled)
  })

  it('ramps to silence when stopped and restarts without duplicating nodes', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    preview.update(0.5)
    const [context] = contexts
    const [gain] = context.gains

    preview.stop()
    expect(preview.isRunning).toBe(false)
    expect(gain.gain.targets.at(-1)).toBe(0)

    // A stopped preview ignores signal updates, so it cannot unmute itself.
    preview.update(1)
    expect(gain.gain.value).toBe(0)

    expect(preview.start()).toBe(true)
    expect(contexts).toHaveLength(1)
    expect(context.oscillators).toHaveLength(1)
    expect(preview.isRunning).toBe(true)
    expect(gain.gain.value).toBeGreaterThan(0)
  })

  it('applies waveform and carrier changes to the live graph', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [oscillator] = contexts[0].oscillators

    preview.setSettings({
      ...DEFAULT_AUDIO_PREVIEW_SETTINGS,
      waveform: 'square',
      frequencyHz: 440,
    })
    expect(oscillator.type).toBe('square')
    expect(oscillator.frequency.value).toBe(440)

    // Settings edited while stopped are re-asserted by the next start.
    preview.stop()
    preview.setSettings({ ...DEFAULT_AUDIO_PREVIEW_SETTINGS, frequencyHz: 110 })
    expect(oscillator.frequency.value).toBe(440)
    preview.start()
    expect(oscillator.frequency.value).toBe(110)
  })

  it('tears the graph down on dispose', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [context] = contexts
    const [oscillator] = context.oscillators

    preview.dispose()
    expect(oscillator.stopped).toBe(true)
    expect(oscillator.outputs).toHaveLength(0)
    expect(context.closed).toBe(true)
    expect(preview.isRunning).toBe(false)
  })

  it('silences while paused and restores the current level on resume', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [gain] = contexts[0].gains
    const level = DEFAULT_AUDIO_PREVIEW_SETTINGS.level

    preview.update(1)
    expect(gain.gain.value).toBeCloseTo(level, 6)

    preview.pause()
    expect(gain.gain.value).toBe(0)
    const scheduled = gain.gain.targets.length

    // While paused the signal is still recorded, but nothing is scheduled.
    preview.update(-1)
    preview.update(1)
    expect(gain.gain.targets).toHaveLength(scheduled)
    expect(gain.gain.value).toBe(0)

    // Resume returns to the level the signal is asking for now, not the one held at pause.
    preview.resume()
    expect(gain.gain.value).toBeCloseTo(level, 6)
  })

  it('never unmutes a preview that was switched off while paused', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [gain] = contexts[0].gains

    preview.update(1)
    preview.pause()
    preview.stop()
    preview.resume()

    expect(preview.isRunning).toBe(false)
    expect(gain.gain.value).toBe(0)
  })

  it('restarts unmuted after a paused stop', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [gain] = contexts[0].gains

    preview.pause()
    preview.stop()
    expect(preview.start()).toBe(true)

    preview.update(1)
    expect(gain.gain.value).toBeCloseTo(DEFAULT_AUDIO_PREVIEW_SETTINGS.level, 6)
  })

  it('sounds a played note at once and keeps it latched', () => {
    installFakeAudio()
    const preview = createPreview()
    // An override set before the graph exists is used when it is built.
    preview.setCarrierOverride(220)
    preview.start()
    const [oscillator] = contexts[0].oscillators
    expect(oscillator.frequency.value).toBeCloseTo(220, 6)

    // A note change is written with the fast constant, so it is audible immediately.
    preview.setCarrierOverride(261.63)
    expect(oscillator.frequency.value).toBeCloseTo(261.63, 6)
    expect(oscillator.frequency.automations.at(-1)?.tau).toBe(NOTE_TAU_SEC)

    // Signal updates never move the carrier: releasing a note leaves the pitch alone, which
    // is exactly what used to snap it back to A440 during the release tail.
    preview.update(0.4)
    preview.update(-1)
    expect(oscillator.frequency.value).toBeCloseTo(261.63, 6)

    // Clearing the latch returns to the Carrier setting.
    preview.setCarrierOverride(null)
    expect(oscillator.frequency.value).toBeCloseTo(
      DEFAULT_AUDIO_PREVIEW_SETTINGS.frequencyHz,
      6,
    )

    // An extreme note is clamped, never handed to the oscillator raw.
    preview.setCarrierOverride(1)
    expect(oscillator.frequency.value).toBe(CARRIER_FLOOR_HZ)
    preview.setCarrierOverride(999999)
    expect(oscillator.frequency.value).toBe(CARRIER_CEIL_HZ)
  })

  it('gives pitch control back to the Carrier slider when it is moved', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [oscillator] = contexts[0].oscillators

    preview.setCarrierOverride(261.63)
    expect(oscillator.frequency.value).toBeCloseTo(261.63, 6)

    // Dragging the Carrier slider must win over the latched note...
    preview.setSettings({ ...DEFAULT_AUDIO_PREVIEW_SETTINGS, frequencyHz: 330 })
    expect(oscillator.frequency.value).toBeCloseTo(330, 6)
    // ...and that write uses the smooth slider constant rather than the note one.
    expect(oscillator.frequency.automations.at(-1)?.tau).toBe(SMOOTHING_TAU_SEC)

    // Any other setting change leaves the latch alone.
    preview.setCarrierOverride(392)
    preview.setSettings({ ...DEFAULT_AUDIO_PREVIEW_SETTINGS, frequencyHz: 330, level: 0.2 })
    expect(oscillator.frequency.value).toBeCloseTo(392, 6)
  })

  it('keeps the latched note across a stop and restart', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    const [oscillator] = contexts[0].oscillators

    preview.setCarrierOverride(196)
    preview.stop()
    expect(preview.start()).toBe(true)
    expect(oscillator.frequency.value).toBeCloseTo(196, 6)
  })

  it('tolerates being stopped twice, so a panicky double-click is harmless', () => {
    installFakeAudio()
    const preview = createPreview()
    preview.start()
    preview.update(0.5)
    const [gain] = contexts[0].gains

    preview.stop()
    const scheduled = gain.gain.targets.length
    preview.stop()

    expect(preview.isRunning).toBe(false)
    expect(gain.gain.value).toBe(0)
    expect(gain.gain.targets).toHaveLength(scheduled)
  })
})
