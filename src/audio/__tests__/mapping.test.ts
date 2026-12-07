import { describe, expect, it } from 'vitest'
import {
  DEFAULT_AUDIO_PREVIEW_SETTINGS,
  DEPTH_MAX,
  FREQUENCY_MAX,
  FREQUENCY_MIN,
  LEVEL_MAX,
  LEVEL_MIN,
  PREVIEW_SLOTS,
  PREVIEW_WAVEFORMS,
  amplitudeFor,
  clampDepth,
  clampFrequency,
  clampLevel,
  clampSettings,
  clampSlot,
  clampWaveform,
  detuneFor,
  frequencyFor,
} from '../mapping'

const settings = DEFAULT_AUDIO_PREVIEW_SETTINGS

describe('audio preview mapping', () => {
  it('maps a bipolar control value onto a unipolar gain', () => {
    expect(amplitudeFor(-1, 1)).toBeCloseTo(0, 6)
    expect(amplitudeFor(0, 1)).toBeCloseTo(0.5, 6)
    expect(amplitudeFor(0.5, 1)).toBeCloseTo(0.75, 6)
    expect(amplitudeFor(1, 1)).toBeCloseTo(1, 6)
    expect(amplitudeFor(1, 0.4)).toBeCloseTo(0.4, 6)
  })

  it('never lets the gain leave 0..1, whatever it is fed', () => {
    expect(amplitudeFor(-4, 1)).toBe(0)
    expect(amplitudeFor(4, 1)).toBe(1)
    expect(amplitudeFor(1, 8)).toBe(1)
    expect(amplitudeFor(1, -1)).toBe(0)
    expect(amplitudeFor(0, LEVEL_MIN)).toBe(0)
    expect(amplitudeFor(1, LEVEL_MAX)).toBe(1)
    // The engine sanitises NaN to "no signal" (0), so half level - never a silent NaN gain.
    expect(amplitudeFor(Number.NaN, 1)).toBeCloseTo(0.5, 6)
    expect(amplitudeFor(Number.POSITIVE_INFINITY, 1)).toBe(1)
    expect(amplitudeFor(Number.NEGATIVE_INFINITY, 1)).toBe(0)
  })

  it('tracks the control value as symmetric detune in cents', () => {
    expect(detuneFor(0, 1200)).toBe(0)
    expect(detuneFor(1, 1200)).toBeCloseTo(1200, 6)
    expect(detuneFor(-1, 1200)).toBeCloseTo(-1200, 6)
    expect(detuneFor(0.5, 1200)).toBeCloseTo(600, 6)
    // Depth 0 (the default) means a steady carrier, and the depth itself is clamped.
    expect(detuneFor(0.75, 0)).toBe(0)
    expect(detuneFor(1, DEPTH_MAX * 2)).toBeCloseTo(DEPTH_MAX, 6)
    expect(detuneFor(1, -500)).toBe(0)
    expect(detuneFor(Number.NaN, 1200)).toBe(0)
  })

  it('reports the resulting frequency for the readout', () => {
    const tracked = { ...settings, frequencyHz: 220, depthCents: 1200 }
    expect(frequencyFor(tracked, 0)).toBeCloseTo(220, 6)
    expect(frequencyFor(tracked, 1)).toBeCloseTo(440, 6)
    expect(frequencyFor(tracked, -1)).toBeCloseTo(110, 6)
    // No tracking: y has no effect on pitch.
    expect(frequencyFor({ ...settings, frequencyHz: 440, depthCents: 0 }, 1)).toBeCloseTo(440, 6)
  })

  it('clamps the individual scalars to their documented ranges', () => {
    expect(clampLevel(Number.NaN)).toBe(0)
    expect(clampLevel(0.5)).toBe(0.5)
    expect(clampLevel(3)).toBe(1)
    expect(clampLevel(-3)).toBe(0)

    expect(clampFrequency(Number.NaN)).toBe(settings.frequencyHz)
    expect(clampFrequency(0)).toBe(FREQUENCY_MIN)
    expect(clampFrequency(99999)).toBe(FREQUENCY_MAX)
    expect(clampFrequency(440)).toBe(440)

    expect(clampDepth(Number.NaN)).toBe(0)
    expect(clampDepth(-10)).toBe(0)
    expect(clampDepth(DEPTH_MAX + 1)).toBe(DEPTH_MAX)
  })

  it('falls back to defaults for unknown waveforms and slots', () => {
    expect(clampWaveform('triangle')).toBe('triangle')
    expect(clampWaveform('noise')).toBe(settings.waveform)
    expect(clampWaveform(undefined)).toBe(settings.waveform)
    expect(clampSlot('fun4')).toBe('fun4')
    expect(clampSlot('fun9')).toBe(settings.slotId)
    expect(clampSlot(42)).toBe(settings.slotId)
  })

  it('repairs stored settings instead of trusting them', () => {
    expect(clampSettings(undefined)).toEqual(settings)
    expect(clampSettings(null)).toEqual(settings)
    expect(clampSettings('nonsense')).toEqual(settings)
    expect(clampSettings({})).toEqual(settings)

    const repaired = clampSettings({
      waveform: 'square',
      slotId: 'fun3',
      level: 4,
      frequencyHz: 5,
      depthCents: 99999,
    })
    expect(repaired).toEqual({
      waveform: 'square',
      slotId: 'fun3',
      level: 1,
      frequencyHz: FREQUENCY_MIN,
      depthCents: DEPTH_MAX,
    })

    // Wrong types are treated as missing, not coerced.
    expect(clampSettings({ level: '0.9', frequencyHz: [] })).toEqual(settings)
  })

  it('offers every slot and four distinct waveforms', () => {
    expect(PREVIEW_SLOTS).toEqual(['fun1', 'fun2', 'fun3', 'fun4'])
    const ids = PREVIEW_WAVEFORMS.map((waveform) => waveform.id)
    expect(ids).toEqual(['sine', 'triangle', 'sawtooth', 'square'])
    expect(new Set(ids).size).toBe(ids.length)
    // The default waveform must be one the UI can select, or the select shows nothing.
    expect(ids).toContain(settings.waveform)
  })
})
