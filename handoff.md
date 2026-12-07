# Handoff

**Status:** 2026-12-07, 30 commits, working tree clean. Pages deploy **#13 is green for
`16ac37d`** — the audio preview is live (later commits are documentation).
https://rbdgt.github.io/FUN-visualizer/

The preview is an audition bench, not a V.A.S.T. reconstruction: one FUN drives one
destination (level, pitch or filter cutoff) through one Drive amount. It is off at startup,
silent while the tab is hidden, and its carrier defaults to concert A.

Read [starthere.md](starthere.md) first if you are new to the project; this file is the
"where we stopped" note.

## What exists

| Area | State |
| --- | --- |
| Equation registry | **49** equations transcribed from K2500 Performance Guide ch.16, each with label, description, category, `source` page, `verified`, `precision`, and per-model availability |
| Signal sources | LFO 1/2 (6 shapes incl. deterministic sample & hold), tempo-locked GPhas1, one ADSR mirrored onto ENV2/ENV3/AMPENV, velocity, 5 controllers, `off`/`on` |
| Engine | 1 ms tick, 20 ms FUN latch, FUN1→FUN4 sequencing with hardware-equivalent forward-reference delay, `Float32Array` ring buffers, snapshot, freeze, per-slot state reset on equation change |
| UI | Header (patch, timebase, freeze, **PANIC**, reset, save/load, theme), Sources panel (sliders with numeric entry, two LFOs, ADSR + velocity + momentary/latched gate), Note input panel (keys, octave, key velocity, MIDI device), Audio preview panel, 4 FUN cards, oscilloscope with per-trace toggles (opens on A, B and Y1). Three panes from 1280 px: Sources ‖ Note + Audio ‖ scope + rack; in the stacked layout each panel collapses via a header chevron |
| Patches | 5 presets, JSON export/import with strict validation, localStorage persistence, velocity-aware backward compatibility |
| Themes | `studio` (dark) and `retro` (light LCD, 700-level trace palette) |
| Audio preview | Optional, off and silent at startup, and silent again while the tab is hidden. One oscillator; the chosen FUN drives **one** destination (level, pitch or filter cutoff) through one Drive amount, everything else parked. Graph: osc → biquad (allpass unless cutoff) → gain(0) → compressor → destination, built inside the enabling click and parked when muted. `Carrier follows note` sounds the played pitch (A4 = 440), written with a 2 ms ramp so it arrives with the attack, and **latches**: a released note keeps its pitch through the release until the Carrier slider is touched. Settings persist; the on/off flag does not |
| Note input | Computer keyboard (`event.code`, piano rows, `Z`/`X` octave) and Web MIDI devices. Monophonic with last-note priority; notes open the gate and drive the velocity source through a transient overlay, so the patch, its preset id and `localStorage` are never touched. Keystrokes use a "Key velocity" setting because they cannot carry one; MIDI devices send their own note and velocity. Off by default; released on blur/hide |
| Deployment | GitHub Actions → Pages, gated on lint + typecheck + tests + a gzipped bundle budget (100 kB), `BASE_PATH` derived from repo name. Pull requests run the same gate and stop before the deploy job |
| Tests | 125 passing across catalog, sources, engine, presets, patch files, control scale, audio mappings and graph wiring, note input, focus rules and MIDI parsing |

## What happened, in commits

| Commit | Change |
| --- | --- |
| `1c71ef2` | Replaced the invented equation list with the 49 documented ones; toolchain wiring |
| `351e8fd` | Virtual signal sources |
| `a57df0f` | `FunEngine` + engine tests |
| `40e6b0c` | Full UI workspace |
| `c23080e` | Presets, session persistence, README |
| `5f2c9db` | Trace colours separated (A vs Y1 clash; k2000 theme had duplicate hexes) |
| `cd46969` | Retro (light LCD) theme; patch save/load |
| `5242aae` | Numeric entry for every slider |
| `39bfcd2` | GitHub Pages workflow + `BASE_PATH` |
| `5c91624` | Action majors bumped to clear the Node 20 deprecation |
| `1a07cf8` | `configure-pages` with `enablement: true` |
| `0f3f0c7` | Momentary gate + latch; velocity |
| `6228de7` | `k2000` theme renamed to `retro` |
| `b360068` | Public-release polish: MIT, favicon, screenshot, package metadata |
| `afc1513` | LICENSE reduced to exact MIT text so GitHub detects it |
| `1550b01` | Icon moved to a new URL so browsers refetch it |
| `56877bc` | `starthere.md` + this file: onboarding and resumption notes |
| `d9f10c0` | Oscilloscope opens on A, B and Y1 instead of A + Y1 + Y2 |
| `06e80c4` | `handoff.md` / `starthere.md` rounded up after the default-view change |
| `3d508db` | Optional audio preview: pure mappings + Web Audio graph in `src/audio/`, `useAudioPreview` hook, `AudioPanel`, muted-by-default toggle; suite 62 → 77 |
| `0c4f834` | Preview reshaped to an audition bench: one Destination dropdown (level / pitch / filter cutoff) + one Drive amount, plus a biquad filter destination; suite 77 → 82 |
| `aba2e08` | Preview goes silent while the tab is hidden (`pause()`/`resume()` on `visibilitychange` + `pagehide`/`pageshow`, context never suspended); suite 82 → 85 |
| `5347f12` | Carrier defaults to concert A (`DEFAULT_CARRIER_HZ = 440`) with a 440 reset chip, so the pitch destination detunes around a real reference; suite 85 → 86 |
| `16ac37d` | CI: gzipped bundle budget (100 kB JS+CSS) enforced after the build; pull requests run the same gate with the deploy job guarded by `event_name`; concurrency per ref |

> **History was rewritten once** (to fix commit authorship), so hashes quoted in older chat
> logs no longer resolve. If your clone predates it: `git fetch && git reset --hard origin/main`.

## Decisions worth not re-litigating

| Decision | Why |
| --- | --- |
| 1 ms tick **and** 20 ms latch | Hardware evaluates FUNs every 20 ms; a finer tick keeps the scope and the sawtooth LFOs smooth |
| Only equations present on the instrument | The previous set contained inventions (`a/b`, `a>b`, triggered ramps); they were deleted, not hidden |
| FUN inputs read the previous value (except earlier slots in the same tick) | Matches the manual's one-cycle delay for "FUN2 into FUN1" |
| Polarity-aware `Quantize b to a` | Step count depends on whether input b is bipolar (1–8) or unipolar (1–16) |
| Velocity peaks the envelope *and* is a routable source | Mirrors VELOCITY as a control source; keeps the single-note model honest |
| Gate is momentary with an optional latch | Latch is a UI preference and is deliberately not persisted in patches |
| `retro` = interpretation of the K2 LCD, not a replica | The real panel is dark-on-light; a faithful replica would need a bitmap font |
| `BASE_PATH` env var | Local dev stays at `/`, Pages builds under `/<repo>/`, repo renames cannot break it |
| MIT licence | Wanted to be forkable and shareable with the Kurzweil community |
| Default view is A + B + Y1 | The default patch (`a + b`) then reads as its two operands plus its result; hiding B behind a dimmed toggle and lighting Y2 up instead made the first screen harder to read than the maths |
| Trace visibility stays out of `localStorage` | It is a viewing preference, not part of the patch — reload returns to the default view, so no stale session can restore a confusing selection |
| The preview drives **one destination at a time** | This is an audition bench for FUN output, not a V.A.S.T. reconstruction: one Destination dropdown plus one Drive slider answers "what does this FUN do to this parameter?" faster than three simultaneous routes competing for the ear. The maths is per-destination, so a route list would be a UI change if simultaneous modulation is ever wanted |
| The preview filter is an audition filter, not a V.A.S.T. block | Nothing about the K2500's DSP algorithms is claimed; a plain biquad is enough to hear a FUN sweep a corner. It is bypassed with `type = 'allpass'` rather than by rewiring, so changing destination never clicks |
| The preview silences itself while the tab is hidden | Control rate is `requestAnimationFrame`-driven, so a hidden tab either freezes the maths or — when the browser throttles rAF to ~1 fps — makes the `MAX_TICKS_PER_FRAME` cap (100 ticks) sound like 10 % slow motion; a held control value droning on is worse than silence. `pause()` ramps the gain to 0 and deliberately leaves the context running, so coming back needs no `resume()` outside a gesture (the one thing Safari refuses) |
| Note input is an overlay, never a patch edit | `SourcesConfig` is the saved patch: writing a keystroke's gate/velocity into it would mark the patch "Custom", persist a transient value and fight the velocity slider. The engine is handed `applyNoteInput(sources, note)` instead, so the patch keeps its own values underneath |
| No note/KEYNUM source for the FUNs | The manuals in `docs/fun-research.md` contain no KEYNUM source, so exposing a note input to the equations would be an unsourced invention (rule 5). The note currently reaches only the envelope/velocity overlay and the audio carrier |
| Keyboard velocity is a setting, not a measurement | A computer keyboard cannot report velocity; pretending otherwise would be a lie in the UI. MIDI devices supply the real value, keystrokes use 0.79 (≈100/127) until changed |
| Only *text* fields keep keystrokes | The first guard skipped any form control, so clicking the "Computer keys" checkbox (or a slider, or a trace toggle) silently killed the keyboard — the bug that sent this branch back. `isTextEntryTarget()` allows checkboxes, ranges and buttons to hold focus, and the toggles blur themselves so Space keeps freezing |
| The played pitch latches | Returning the carrier to A440 on note-off shifted the pitch *during the release tail*, which is audibly wrong. The last note played now owns the carrier through the release and beyond; moving the Carrier slider (or switching follow off) hands control back. A440 is only the at-rest default |
| Three panes from 1280 px, one scrolling page below | Sources, Note + Audio and the scope all need to be visible while auditioning, and a single ~1450 px column meant scrolling for the audio controls. Below `xl` the shape stacks and `main` scrolls as a page — the old fixed-height `overflow-hidden` grid gave its auto rows more height than the viewport and clipped the scope row off the bottom, which cut the canvas across the FUN cards |
| Panic cuts the audio, it does not reset it | A bench that can suddenly be loud needs a kill switch next to the title, not a checkbox below the fold. `PANIC` ramps the master to 0, switches the preview off, drops held notes and forgets the latched pitch; destination, drive, level and carrier survive. No keyboard shortcut, because `Esc` already cancels a numeric edit and silently cutting sound while typing would be worse than none |
| Layout responds to its own width, not the viewport | `SliderRow` had a hard 88 px field plus a 28 px unit, which overflowed 144 px grid cells once the panes narrowed — the stray `s`/BPM and the horizontal scrollbar. The row is now flexible (`min-w-0`, `max-w`, `shrink-0` unit), the pane scrollers clip horizontally, and the Sources groups use container queries (`@container` + `@3xs:grid-cols-2`, i.e. two columns whenever the pane body is ≥ 256 px) so the panel keeps its compact shape at 300–320 px. Envelope rows are labelled `A D S R` (full names in the tooltip and the accessible name): this is a tool for synth people, and the four short labels buy width in a 144 px cell |
| Pane wrappers must not be squashed | At 1024–1279 px the left strip is a flex column taller than the viewport. With `min-h-0` and default shrink, flex squashed those wrappers to zero and their contents painted over each other (Sources over the LFOs). The wrappers are now `shrink-0`: at `lg` they keep their natural height and the strip scrolls, at `xl` they are row items that stretch and scroll internally |

## Known gaps and open questions

Everything below is recorded in [docs/fun-research.md](docs/fun-research.md) with context:

1. **`warp8` wrap table** — 4 of the 8 printed rows match a ±2 wrap, 4 do not. Implemented the
   wrap; the odd rows need hardware confirmation.
2. **`warp1` / `warp2` / `warp3` transfer curves** — the manual describes behaviour and shows
   graphs but gives no formula; current curves are fitted (`precision: 'approximate'`).
3. **`lowpass` / `hipass` cutoff mapping** — four published graphs, no Hz formula.
4. **`ramp(f=a * 10^b)`** — the ramp section says `10^b`; the standalone equation is
   `a·10^(2b)/100`. The ramp uses the literal wording.
5. **`Quantize b to a` level mapping** — step *counts* are transcribed; the snapping is inferred.
6. **K2000 membership** of the 49 equations is inferred from shared page numbers, not from a
   K2000 manual.
7. **K2600 / K2661 / K2700 / K20xx / PC3 / PC4 / Forte** sets are unknown; the registry tags
   `models` per equation so this stays data-only work.
8. **Audio preview stays deliberately coarse** — one oscillator, one destination at a time.
   No audio-rate modulation of the carrier (the FUN outputs are control signals latched
   every 20 ms; resynthesising them at audio rate would be a different feature).
9. **Web MIDI is Chrome/Edge/Firefox only** — Safari has no Web MIDI, so the Note panel says
   so and the keyboard path is the only one there. Note input is monophonic because the
   engine is: one gate, one velocity, one envelope.
9. **Single-note model** — one velocity value and one ADSR mirrored across the three envelope
   sources; no per-note-on history.
10. **Latch state is not persisted** across reloads.

## Local-only artefacts (do not leak these)

- `RESOURCES/` — ~9 MB of Kurzweil manuals, gitignored. Copy anything publishable to `docs/`.
- `refs/cline/checkpoints/*` — editor snapshots that **contain** those manuals. Normal pushes
  never send them, but **never run `git push --mirror`**. To remove:
  `git update-ref -d refs/cline/checkpoints/<id>` then `git gc --prune=now`.
- `.clinerules` is tracked on purpose (project conventions); drop it only if the repo should
  be purely product-facing.

## Verification snapshot

```bash
node -v             # v22.23.5 via fnm — the box default (21.6.1) is below Vite 8's floor
npm run typecheck   # clean
npm test            # 125 passed (15 files)
npm run lint        # clean
npm run build       # ~295 kB JS, ~16 kB CSS raw / ~91 kB gzipped (CI budget 100 kB)
```

`npm ci` was required here: the working copy arrived without `node_modules`. `fnm exec
--using=22 -- npm …` cannot spawn the `npm.cmd` shim, so prefix the Node 22 install dir
(`%APPDATA%\fnm\node-versions\v22.23.5\installation`) onto `PATH` and call `npm` directly.

Repo metadata: description + homepage + 9 topics set, `license.spdx_id: MIT`, Pages source =
GitHub Actions, latest run green.

## Good next steps, in order

1. **Audio preview follow-ups** — shipped and live: one destination + one Drive amount,
   biquad filter, hidden-tab muting, A440 carrier. Next, in order: one oscillator per FUN
   slot with a small mixer, then a level meter — both still read `engine.snapshot()`. A
   listen on Safari (autoplay + `resume()` behaviour) is still worth doing.
2. **Retro screenshot + a "Themes" section** in the README — paired screenshots sell the app.
3. **Additional model sets** when a manual or desktop SoundEditor turns up: add the id, tag
   `models`, extend `docs/fun-research.md`. The compiler enforces definition/implementation
   symmetry, so this is data-only work.
4. **Close the four curve questions** (items 1–4 above) — needs hardware time or a cleaner scan.
5. Smaller: per-card sparklines, a bundled patch library (presets already export).

## How to resume

```bash
git pull --ff-only     # or: git fetch && git reset --hard origin/main
npm ci
npm test               # expect 125 passing
npm run dev
```

Run all of this under Node 22 (`fnm install 22`, then put that install dir first on
`PATH` — `fnm exec --using=22 -- npm` fails, see Verification snapshot above).

Check https://github.com/rbdgt/FUN-visualizer/actions for the last deploy before changing
anything — if it is red, that is the first thing to fix.

