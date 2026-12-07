# Handoff

**Status:** 2026-12-07, working tree clean, `main` at `e8f1ce6` plus this note. Live at
https://rbdgt.github.io/FUN-visualizer/ — 90 tests, 88.3 kB gzipped against a 100 kB budget,
last deploy green.

On `main`: the 49-equation engine and scope, the audio preview (one destination + one Drive
amount, biquad filter, hidden-tab muting, A440 carrier), the **PANIC** kill switch, and the
responsive layout — one wide control column, collapsible panels, container-query pairing, wheel
nudging on every slider.

> **Parked work:** keyboard/MIDI note input is finished but **not** on `main`. The code is on
> `feat/note-input` (`5329532`); the porting guide — file map, integration points, the pitfalls
> that cost a revert — is on `docs/note-input-guide`:
> https://github.com/rbdgt/FUN-visualizer/blob/docs/note-input-guide/docs/note-input.md
> Nothing merges to `main` until it is asked for.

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
| UI | Header (patch, timebase, freeze, **PANIC**, reset, save/load, theme), Sources panel (sliders with numeric entry, two LFOs, ADSR + velocity + momentary/latched gate), Audio preview panel, 4 FUN cards, oscilloscope with per-trace toggles (opens on A, B and Y1). From 1280 px: one wide control column (Sources, then Audio) beside the scope and rack, with paired controls inside; in the stacked layout each panel collapses via a header chevron. Slider rows take the mouse wheel (2 % of the track per notch, 10 % with Shift) and have a knob-height hover band |
| Patches | 5 presets, JSON export/import with strict validation, localStorage persistence, velocity-aware backward compatibility |
| Themes | `studio` (dark) and `retro` (light LCD, 700-level trace palette) |
| Audio preview | Optional, off and silent at startup, and silent again while the tab is hidden. One oscillator; the chosen FUN drives **one** destination (level, pitch or filter cutoff) through one Drive amount, everything else parked. Graph: osc → biquad (allpass unless cutoff) → gain(0) → compressor → destination, built inside the enabling click and parked when muted. Settings persist; the on/off flag does not |
| Deployment | GitHub Actions → Pages, gated on lint + typecheck + tests + a gzipped bundle budget (100 kB), `BASE_PATH` derived from repo name. Pull requests run the same gate and stop before the deploy job |
| Tests | 90 passing across catalog, sources, engine, presets, patch files, control scale, audio mappings and audio graph wiring |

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
| `7c946a0` | Revert of note input, which had landed without instruction; `main` back to the audio preview only, plus the rule that `main` moves only on explicit instruction |
| `a8c4dbe` | PANIC button in the header: kill switch that mutes and switches the preview off while keeping every setting; `--danger` tokens for both themes; suite 86 → 87 |
| `f1374a3` | Layout, ported onto `main` without the note-input branch: one wide control column (Sources, then Audio) with paired controls, container-query thresholds (`@3xs` pairs, `@sm` for the LFO pair and full-word envelope), collapsible panels in the stacked layout, flexible `SliderRow`, and the squash/clamp fixes that keep cards inside their boxes and the scope from collapsing |
| `07e4de0` | The scope takes the leftover height (`flex-1` + a 280 px floor) and the FUN rack sits at its natural height, so on a tall window the graph fills the space instead of leaving a dead band under the cards |
| `5e528ba` | Slider rows respond to the mouse wheel (2 % of the track per notch, 10 % with Shift) in position space, with a native `{ passive: false }` listener that only swallows the gesture when it changes the value |
| `e9f24bc` | Sliders get a knob-height hover band (`h-5` instead of `h-1`), with the row gap tightened so the panel does not grow |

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

| `main` is only moved on explicit instruction | Merging publishes to Pages immediately, so it is a release step rather than housekeeping. Note input landed on `main` on 2026-12-07 without that instruction and was withdrawn the same day by revert; the branch keeps the work until it is asked for |
| PANIC cuts the audio, it does not reset it | An audition bench that can suddenly be loud needs a kill switch next to the title, not a checkbox below the fold. `PANIC` ramps the master to 0 and switches the preview off; destination, drive, level, carrier and filter survive. No keyboard shortcut, because `Esc` already cancels a numeric edit |
| One wide control column from 1280 px, one scrolling page below | Sources and the audio controls used to be stacked into a narrow sidebar, so everything was a scroll away. At 1280 px the column widens to 480 px and the panels pair their controls up (two to a row, LFOs side by side), putting the whole audition surface on screen. Below `xl` the column narrows to 340 px, and below `lg` the shape stacks and `main` scrolls as a page — the old fixed-height `overflow-hidden` grid gave its auto rows more height than the viewport and clipped the scope row off the bottom, which cut the canvas across the FUN cards |
| Layout responds to its own width, not the viewport | `SliderRow` had a hard 88 px field plus a 28 px unit, which overflowed narrow grid cells — the stray `s`/BPM and a horizontal scrollbar. The row is flexible now (`min-w-0`, `max-w`, `shrink-0` unit), pane scrollers clip horizontally, and the panels use container queries on their own bodies: `@3xs` (≥ 256 px) pairs inputs, controllers, audio selects and the filter group; `@sm` (≥ 384 px) is what lets the LFO blocks and the full-word envelope row sit side by side, so labels never get squeezed into abbreviations |
| Wheel over a slider nudges it | Values move in *position* space (2 % of the track, 10 % with Shift) so a log slider like LFO rate feels like a linear one. React's `onWheel` is registered passively at the root, where `preventDefault()` is ignored, so `SliderRow` attaches a native listener with `{ passive: false }` — and only swallows the event when the value actually changes, so scrolling past an end still scrolls the page |
| Cards are never squeezed, and never paint outside themselves | A scrolling flex column hands its children less height than their content, and with the default `flex-shrink: 1` each one collapsed and spilled into the next — that is the panel-over-panel jumble at 1024–1279 px (the envelope leaking past Sources, the audio card riding over it). `Panel` and the pane wrappers are `shrink-0`, so they keep their natural height and the column scrolls; the oscilloscope card also clips its own overflow. The scope has an explicit `clamp()` height below `lg` and a `min-h` floor above it, with `flex: 1` so it takes the leftover height: a tall window grows the graph until the FUN rack ends at the bottom edge, and a short one shrinks the rack (which scrolls) instead of the graph |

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
9. **Single-note model** — one velocity value and one ADSR mirrored across the three envelope
   sources; no per-note-on history.
10. **Latch state is not persisted** across reloads.
11. **Note input is parked**, finished but not on `main`: `feat/note-input` (`5329532`), with the
    porting guide on the `docs/note-input-guide` branch. It must be *ported*, not merged — see
    that guide.
12. **The Tempo slider only drives GPhas1** (`gphasPhase` advances at `bpm/60` per second), so it
    does nothing observable unless some slot uses `gphas1` as an input. Renaming it "GPhas tempo",
    or dimming it when unused, would say so in the UI; the tooltip already does.
13. **Wheel direction is unconfirmed** — wheel up raises the value (matching the track's
    left-to-right direction). One-line flip in `wheelPosition` if it feels backwards.
14. **`SliderRow` still accepts `ariaLabel`** but nothing passes it since the envelope went back to
    full words; either use it again or delete it.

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
npm test            # 90 passed (8 files)
npm run lint        # clean
npm run build       # ~286 kB JS, ~16 kB CSS raw / ~88.3 kB gzipped (CI budget 100 kB)
```

`npm ci` was required here: the working copy arrived without `node_modules`. `fnm exec
--using=22 -- npm …` cannot spawn the `npm.cmd` shim, so prefix the Node 22 install dir
(`%APPDATA%\fnm\node-versions\v22.23.5\installation`) onto `PATH` and call `npm` directly.

Repo metadata: description + homepage + 9 topics set, `license.spdx_id: MIT`, Pages source =
GitHub Actions, latest run green.

## Good next steps, in order

1. **Land the parked note input.** Port it, don't merge: [the guide](https://github.com/rbdgt/FUN-visualizer/blob/docs/note-input-guide/docs/note-input.md)
   has the file map, the three integration points and the pitfalls (broad key guard, pitch
   snapping back on release, effect latency on the attack). Remember `PANIC` then also has to
   release held notes.
2. **Two small UI truths.** The **Tempo** slider only drives GPhas1 — rename it or dim it when no
   slot uses `gphas1` (item 12). Confirm or flip the wheel direction (item 13), and either use or
   delete `SliderRow`'s `ariaLabel` (item 14).
3. **Audio follow-ups** — one oscillator per FUN slot with a small mixer, then a level meter; both
   still read `engine.snapshot()`. A listen on Safari (autoplay + `resume()`) is still worth doing.
4. **Retro screenshot + a "Themes" section** in the README — paired screenshots sell the app.
5. **Then the backlog**: additional model sets (data-only, the compiler enforces symmetry), the
   four curve questions in `docs/fun-research.md` (needs hardware time), per-card sparklines, a
   bundled patch library (presets already export).

## How to resume

```bash
git pull --ff-only     # or: git fetch && git reset --hard origin/main
npm ci
npm test               # expect 90 passing
npm run dev
```

Run all of this under Node 22 (`fnm install 22`, then put that install dir first on
`PATH` — `fnm exec --using=22 -- npm` fails, see Verification snapshot above).

Check https://github.com/rbdgt/FUN-visualizer/actions for the last deploy before changing
anything — if it is red, that is the first thing to fix.

