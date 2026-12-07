// src/hooks/useAudioPreview.ts
import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioPreview } from '../audio/preview'
import { DEFAULT_AUDIO_PREVIEW_SETTINGS, clampSettings } from '../audio/mapping'
import type { AudioPreviewSettings } from '../audio/mapping'
import type { FunEngine } from '../engine/engine'

export interface AudioPreviewController {
  enabled: boolean
  /** False when the browser has no Web Audio; the panel then explains why it is inert. */
  supported: boolean
  settings: AudioPreviewSettings
  /** Must be called from a user gesture: it creates the AudioContext on first use. */
  toggle: () => void
  setSettings: (settings: AudioPreviewSettings) => void
}

/**
 * Feeds a FUN output into the audio preview.
 *
 * The graph is created on the first `toggle()` - inside the click, so the browser's
 * autoplay policy is satisfied - and destroyed when the component unmounts. While the
 * preview is on, a `requestAnimationFrame` loop pushes `engine.snapshot()` into it at the
 * display rate; a slower timer would make latched 20 ms steps audible as zipper noise.
 *
 * `engine.snapshot()` is the documented seam: nothing here reaches into engine internals.
 */
export function useAudioPreview(
  engine: FunEngine,
  initial?: AudioPreviewSettings,
  /** Frequency of the note being played, when note input is on; null when nothing is held. */
  carrierNoteHz: number | null = null,
): AudioPreviewController {
  const [supported] = useState(() => AudioPreview.isSupported())
  const [enabled, setEnabled] = useState(false)
  const [settings, setSettingsState] = useState<AudioPreviewSettings>(() =>
    clampSettings(initial ?? DEFAULT_AUDIO_PREVIEW_SETTINGS),
  )

  const previewRef = useRef<AudioPreview | null>(null)
  const settingsRef = useRef(settings)
  /** Note-following carrier held in a ref so `toggle` can apply it right after `start()`. */
  const carrierRef = useRef<number | null>(null)
  // Mirror of `enabled` so `toggle` stays stable and never reads a stale closure.
  const enabledRef = useRef(false)

  const setSettings = useCallback((next: AudioPreviewSettings) => {
    const clamped = clampSettings(next)
    settingsRef.current = clamped
    setSettingsState(clamped)
    previewRef.current?.setSettings(clamped)
  }, [])

  const toggle = useCallback(() => {
    if (!supported) return
    if (enabledRef.current) {
      enabledRef.current = false
      setEnabled(false)
      previewRef.current?.stop()
      return
    }

    let preview = previewRef.current
    if (!preview) {
      preview = new AudioPreview(settingsRef.current)
      previewRef.current = preview
    }
    // Starting here (not in an effect) keeps `resume()` inside the user gesture.
    if (!preview.start(settingsRef.current)) {
      previewRef.current = null
      return
    }
    preview.setCarrierOverride(carrierRef.current)
    enabledRef.current = true
    setEnabled(true)
  }, [supported])

  useEffect(() => {
    if (!enabled) return
    let frameId = 0
    const step = () => {
      const preview = previewRef.current
      if (preview) {
        const slotId = settingsRef.current.slotId
        preview.update(engine.snapshot().slots[slotId].y)
      }
      frameId = requestAnimationFrame(step)
    }
    frameId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frameId)
  }, [engine, enabled])

  useEffect(() => {
    if (!enabled) return
    // The engine and this loop both run on requestAnimationFrame, which stops when the tab
    // is hidden (or throttles, turning the 100-tick catch-up cap into slow motion). Silence
    // the preview rather than let a frozen control value drone on; the event listener does
    // the muting itself because the rAF loop is exactly what is dead at that moment.
    const sync = () => {
      const preview = previewRef.current
      if (!preview) return
      if (document.hidden) preview.pause()
      else preview.resume()
    }
    const hide = () => previewRef.current?.pause()
    const show = () => previewRef.current?.resume()

    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', show)
    // The tab may already be hidden by the time the preview is switched on.
    sync()
    return () => {
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', show)
    }
  }, [enabled])

  // A held note wins over the Carrier slider, but only when the audio panel asks it to.
  useEffect(() => {
    const override = settings.followNote ? carrierNoteHz : null
    carrierRef.current = override
    previewRef.current?.setCarrierOverride(override)
  }, [carrierNoteHz, settings.followNote])

  useEffect(() => {
    return () => {
      previewRef.current?.dispose()
      previewRef.current = null
      enabledRef.current = false
    }
  }, [])

  return { enabled, supported, settings, toggle, setSettings }
}
