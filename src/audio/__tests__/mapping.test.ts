import { describe, expect, it } from 'vitest'
import {
  CARRIER_CEIL_HZ,
  CARRIER_FLOOR_HZ,
  CUTOFF_CEIL_HZ,
  CUTOFF_FLOOR_HZ,
  CUTOFF_MAX,
  CUTOFF_MIN,
  CUTOFF_TRACK_MAX_OCTAVES,
  DEFAULT_AUDIO_PREVIEW_SETTINGS,
  DEFAULT_CARRIER_HZ,
  DRIVE_MAX,
  FREQUENCY_MAX,
  FREQUENCY_MIN,
  LEVEL_MIN,
  PITCH_TRACK_MAX_CENTS,
  PREVIEW_DESTINATIONS,
  PREVIEW_FILTERS,
  PREVIEW_SLOTS,
  PREVIEW_WAVEFORMS,
  Q_MAX,
  Q_MIN,
  carrierFor,
  clampCarrier,
  clampCutoff,
  clampDestination,
  clampDrive,
  clampFilterType,
  clampFrequency,
  clampLevel,
  clampQ,
  clampSettings,
  clampSlot,
  clampWaveform,
  cutoffFor,
  detuneFor,
  frequencyFor,
  gainFor,
  levelGainFor,
  resolvedFrequency,
} from '../mapping'

const settings = DEFAULT_AUDIO_PREVIEW_SETTINGS

describe('audio preview mapping', () => {
  it('blends level tracking with the drive amount', () => {
    // drive 0 parks the gain at the level, whatever the signal does.
    expect(levelGainFor(-1, 0.4, 0)).toBeCloseTo(0.4, 6)
    expect(levelGainFor(0, 0.4, 0)).toBeCloseTo(0.4, 6)
    expect(levelGainFor(1, 0.4, 0)).toBeCloseTo(0.4, 6)
    // drive 1 is the unipolar view: -1 silence, 0 half, +1 full level.
    expect(levelGainFor(-1, 0.4, 1)).toBeCloseTo(0, 6)
    expect(levelGainFor(0, 0.4, 1)).toBeCloseTo(0.2, 6)
    expect(levelGainFor(1, 0.4, 1)).toBeCloseTo(0.4, 6)
    // Half drive sits between the two.
    expect(levelGainFor(0, 1, 0.5)).toBeCloseTo(0.75, 6)
  })

  it('never lets the gain leave 0..1, whatever it is fed', () => {
    expect(levelGainFor(-4, 1, 1)).toBe(0)
    expect(levelGainFor(4, 1, 1)).toBe(1)
    expect(levelGainFor(1, 8, 1)).toBe(1)
    expect(levelGainFor(1, -1, 1)).toBe(0)
    expect(levelGainFor(1, 1, 8)).toBe(1)
    // Out-of-range drive clamps rather than inverting the modulation.
    expect(levelGainFor(0, 1, -1)).toBe(1)
    expect(levelGainFor(0, 1, DRIVE_MAX)).toBeCloseTo(0.5, 6)
    expect(levelGainFor(1, 1, LEVEL_MIN)).toBe(1)
    // The engine sanitises NaN to "no signal" (0), so half level under full drive.
    expect(levelGainFor(Number.NaN, 1, 1)).toBeCloseTo(0.5, 6)
    expect(levelGainFor(Number.POSITIVE_INFINITY, 1, 1)).toBe(1)
    expect(levelGainFor(Number.NEGATIVE_INFINITY, 1, 1)).toBe(0)
  })

  it('only moves the parameter that is the destination', () => {
    const levelDestination = { ...settings, destination: 'level' as const, level: 0.4, drive: 1 }
    const pitchDestination = { ...settings, destination: 'pitch' as const, level: 0.4, drive: 1 }
    const cutoffDestination = { ...settings, destination: 'cutoff' as const, level: 0.4, drive: 1 }

    expect(gainFor(levelDestination, 0)).toBeCloseTo(0.2, 6)
    expect(gainFor(pitchDestination, 0)).toBeCloseTo(0.4, 6)
    expect(gainFor(cutoffDestination, -1)).toBeCloseTo(0.4, 6)
  })

  it('tracks the control value as symmetric detune in cents', () => {
    expect(detuneFor(0, 1)).toBe(0)
    expect(detuneFor(1, 1)).toBeCloseTo(PITCH_TRACK_MAX_CENTS, 6)
    expect(detuneFor(-1, 1)).toBeCloseTo(-PITCH_TRACK_MAX_CENTS, 6)
    expect(detuneFor(0.5, 1)).toBeCloseTo(600, 6)
    // Drive scales the range; 0 is a steady carrier.
    expect(detuneFor(1, 0)).toBe(0)
    expect(detuneFor(1, 0.5)).toBeCloseTo(600, 6)
    expect(detuneFor(1, -3)).toBe(0)
    expect(detuneFor(Number.NaN, 1)).toBe(0)
  })

  it('reports the resulting frequency, and only detunes for the pitch destination', () => {
    const tracked = { ...settings, frequencyHz: 220, destination: 'pitch' as const, drive: 1 }
    expect(frequencyFor(tracked, 0)).toBeCloseTo(220, 6)
    expect(frequencyFor(tracked, 1)).toBeCloseTo(440, 6)
    expect(frequencyFor(tracked, -1)).toBeCloseTo(110, 6)
    // Any other destination leaves the carrier alone.
    expect(frequencyFor({ ...tracked, destination: 'level' }, 1)).toBeCloseTo(220, 6)
    expect(frequencyFor({ ...tracked, destination: 'cutoff' }, 1)).toBeCloseTo(220, 6)
  })

  it('tunes the default pitch destination around concert A', () => {
    const pitch = { ...settings, destination: 'pitch' as const }
    expect(settings.frequencyHz).toBe(DEFAULT_CARRIER_HZ)
    expect(DEFAULT_CARRIER_HZ).toBe(440)
    // y = 0 is the reference pitch; full drive gives an octave either way.
    expect(frequencyFor(pitch, 0)).toBeCloseTo(440, 6)
    expect(frequencyFor(pitch, 1)).toBeCloseTo(880, 6)
    expect(frequencyFor(pitch, -1)).toBeCloseTo(220, 6)
  })
  it('tracks the filter corner by four octaves at full drive', () => {
    expect(cutoffFor(1200, 0, 1)).toBeCloseTo(1200, 6)
    expect(cutoffFor(1200, 1, 1)).toBeCloseTo(1200 * 2 ** CUTOFF_TRACK_MAX_OCTAVES, 6)
    expect(cutoffFor(1200, -1, 1)).toBeCloseTo(1200 / 2 ** CUTOFF_TRACK_MAX_OCTAVES, 6)
    // Drive scales the range; 0 parks the corner at the base.
    expect(cutoffFor(1200, 1, 0)).toBeCloseTo(1200, 6)
    expect(cutoffFor(1200, 1, 0.5)).toBeCloseTo(4800, 6)
    // The result stays inside the audible, sub-Nyquist window.
    expect(cutoffFor(3000, 1, 1)).toBe(CUTOFF_CEIL_HZ)
    expect(cutoffFor(100, -1, 1)).toBe(CUTOFF_FLOOR_HZ)
    // Sanitised and clamped inputs.
    expect(cutoffFor(Number.NaN, 1, 1)).toBeCloseTo(
      DEFAULT_AUDIO_PREVIEW_SETTINGS.filterCutoffHz * 2 ** CUTOFF_TRACK_MAX_OCTAVES,
      6,
    )
    expect(cutoffFor(0, 0, 1)).toBe(CUTOFF_MIN)
    expect(cutoffFor(1200, Number.NaN, 1)).toBeCloseTo(1200, 6)
    expect(cutoffFor(1200, 1, -1)).toBeCloseTo(1200, 6)
  })

  it('clamps the individual scalars to their documented ranges', () => {
    expect(clampLevel(Number.NaN)).toBe(0)
    expect(clampLevel(0.5)).toBe(0.5)
    expect(clampLevel(3)).toBe(1)
    expect(clampLevel(-3)).toBe(0)

    expect(clampDrive(Number.NaN)).toBe(0)
    expect(clampDrive(-2)).toBe(0)
    expect(clampDrive(DRIVE_MAX * 2)).toBe(DRIVE_MAX)

    expect(clampFrequency(Number.NaN)).toBe(settings.frequencyHz)
    expect(clampFrequency(0)).toBe(FREQUENCY_MIN)
    expect(clampFrequency(99999)).toBe(FREQUENCY_MAX)
    expect(clampFrequency(440)).toBe(440)

    expect(clampCutoff(Number.NaN)).toBe(settings.filterCutoffHz)
    expect(clampCutoff(0)).toBe(CUTOFF_MIN)
    expect(clampCutoff(999999)).toBe(CUTOFF_MAX)

    expect(clampQ(Number.NaN)).toBe(settings.filterQ)
    expect(clampQ(0)).toBe(Q_MIN)
    expect(clampQ(99)).toBe(Q_MAX)
  })

  it('falls back to defaults for unknown waveforms, slots, destinations and filters', () => {
    expect(clampWaveform('triangle')).toBe('triangle')
    expect(clampWaveform('noise')).toBe(settings.waveform)
    expect(clampWaveform(undefined)).toBe(settings.waveform)
    expect(clampSlot('fun4')).toBe('fun4')
    expect(clampSlot('fun9')).toBe(settings.slotId)
    expect(clampSlot(42)).toBe(settings.slotId)
    expect(clampDestination('cutoff')).toBe('cutoff')
    expect(clampDestination('resonance')).toBe(settings.destination)
    expect(clampDestination(null)).toBe(settings.destination)
    expect(clampFilterType('highpass')).toBe('highpass')
    // There is no "off" filter: the destination decides whether the biquad is in circuit.
    expect(clampFilterType('off')).toBe(settings.filterType)
    expect(clampFilterType(7)).toBe(settings.filterType)
  })

  it('repairs stored settings instead of trusting them', () => {
    expect(clampSettings(undefined)).toEqual(settings)
    expect(clampSettings(null)).toEqual(settings)
    expect(clampSettings('nonsense')).toEqual(settings)
    expect(clampSettings({})).toEqual(settings)

    expect(
      clampSettings({
        waveform: 'square',
        slotId: 'fun3',
        destination: 'cutoff',
        drive: 4,
        level: 4,
        frequencyHz: 5,
        filterType: 'bandpass',
        filterCutoffHz: 1,
        filterQ: 99,
      }),
    ).toEqual({
      waveform: 'square',
      slotId: 'fun3',
      destination: 'cutoff',
      drive: DRIVE_MAX,
      level: 1,
      frequencyHz: FREQUENCY_MIN,
      filterType: 'bandpass',
      filterCutoffHz: CUTOFF_MIN,
      filterQ: Q_MAX,
      followNote: true,
    })

    // Wrong types are treated as missing, not coerced.
    expect(clampSettings({ level: '0.9', drive: '1', filterCutoffHz: [] })).toEqual(settings)
  })

  it('loads settings stored before destinations existed', () => {
    // The first cut of the preview stored a `depthCents` pitch depth instead of a
    // destination + drive pair. Such a session must still load, as a level destination.
    const legacy = clampSettings({
      waveform: 'triangle',
      slotId: 'fun2',
      level: 0.5,
      frequencyHz: 440,
      depthCents: 1200,
    })
    expect(legacy).toEqual({
      waveform: 'triangle',
      slotId: 'fun2',
      destination: 'level',
      drive: DRIVE_MAX,
      level: 0.5,
      frequencyHz: 440,
      filterType: 'lowpass',
      filterCutoffHz: settings.filterCutoffHz,
      filterQ: settings.filterQ,
      followNote: true,
    })
  })

  it('offers every slot, destination and filter, and four distinct waveforms', () => {
    expect(PREVIEW_SLOTS).toEqual(['fun1', 'fun2', 'fun3', 'fun4'])
    expect(PREVIEW_DESTINATIONS.map((destination) => destination.id)).toEqual([
      'level',
      'pitch',
      'cutoff',
    ])
    expect(PREVIEW_FILTERS.map((filter) => filter.id)).toEqual(['lowpass', 'highpass', 'bandpass'])
    const waveforms = PREVIEW_WAVEFORMS.map((waveform) => waveform.id)
    expect(waveforms).toEqual(['sine', 'triangle', 'sawtooth', 'square'])
    expect(new Set(waveforms).size).toBe(waveforms.length)
    // The defaults must be selectable, or the selects would show nothing.
    expect(PREVIEW_DESTINATIONS.map((destination) => destination.id)).toContain(
      settings.destination,
    )
    expect(PREVIEW_FILTERS.map((filter) => filter.id)).toContain(settings.filterType)
    expect(waveforms).toContain(settings.waveform)
  })

  it('lets a held note override the carrier, and clamps it', () => {
    const pitch = { ...settings, destination: 'pitch' as const, drive: 1 }
    // No note: the Carrier slider rules (A440 by default).
    expect(carrierFor(pitch, null)).toBeCloseTo(DEFAULT_CARRIER_HZ, 6)
    // A held note wins, before any tracking is applied.
    expect(carrierFor(pitch, 220)).toBeCloseTo(220, 6)
    expect(clampCarrier(Number.NaN)).toBeCloseTo(DEFAULT_CARRIER_HZ, 6)
    expect(clampCarrier(0)).toBe(CARRIER_FLOOR_HZ)
    expect(clampCarrier(999999)).toBe(CARRIER_CEIL_HZ)

    // The readout applies pitch tracking on top of whichever carrier is in force.
    expect(resolvedFrequency(pitch, 0, 440)).toBeCloseTo(440, 6)
    expect(resolvedFrequency(pitch, 1, 440)).toBeCloseTo(880, 6)
    expect(resolvedFrequency({ ...pitch, destination: 'level' }, 1, 440)).toBeCloseTo(440, 6)
    expect(resolvedFrequency(pitch, 1, null)).toBeCloseTo(DEFAULT_CARRIER_HZ * 2, 6)
  })

  it('keeps the note-following preference through a store round trip', () => {
    expect(settings.followNote).toBe(true)
    expect(clampSettings({ followNote: false }).followNote).toBe(false)
    // Wrong types fall back rather than coerce.
    expect(clampSettings({ followNote: 'yes' }).followNote).toBe(true)
    // Sessions saved before note input existed keep following.
    expect(clampSettings({ waveform: 'sawtooth', frequencyHz: 220 }).followNote).toBe(true)
  })
})

