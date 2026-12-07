# Kurzweil V.A.S.T. FUN Visualizer

A browser oscilloscope for the **FUN** (function) system inside Kurzweil's V.A.S.T. synthesis
engine. Four chainable function slots, each taking two control signals and one of the
instrument's real equations, evaluated on a deterministic clock and drawn as live traces.

Everything the app offers exists on the hardware. The equation set was transcribed from
the **K2500 Performance Guide, chapter 16** (`RESOURCES/K25 Performance Guide.pdf`,
printed pages 16-2 … 16-16) — see [`docs/fun-research.md`](docs/fun-research.md) for
what was extracted and what is still open.

**Live demo:** https://rbdgt.github.io/FUN-visualizer/

New here? Read **[starthere.md](starthere.md)**. Picking up the work after a break? See
**[handoff.md](handoff.md)**.

![FUN Visualizer running the S&H Random patch](docs/screenshot.png)

## Quick start

Node **20.19+** or **22.12+** is required (Vite 8).

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # tsc, strict
npm test           # vitest, 119 tests
npm run lint
npm run build
```

Space bar toggles freeze; everything else is on screen. On a wide window (≥ 1280 px) the
controls sit in three panes — **Sources ‖ Note + Audio ‖ scope + FUN rack** — each scrolling on
its own, so the note and audio controls never need hunting for. Narrow windows stack into one
column and the page scrolls, with the scope keeping a usable height; in that stacked layout
every panel gets a chevron in its header (▾/▸) so a long page can be collapsed down to the few
things you are using.

**Gate and velocity.** The gate button is momentary — press and hold to open it, release to
close it (it captures the pointer, so dragging off it still releases cleanly). Tick
**Latch** to turn it into a click-to-toggle. **Velocity** (0…+1, MIDI 127 = +1.000) caps the
envelope peak, scales the sustain level with it, and is also published as a routable FUN
input, so `Velocity` can drive a FUN's `a` or `b` directly.

**Note input.** Tick **Computer keys** in the *Note input* panel and the home rows play
notes: `A S D F G H J K` are the white keys, `W E T Y U` the black ones, `Z`/`X` shift the
octave and Space still freezes. Keys play whenever a *text* field is not focused — buttons,
checkboxes and sliders can hold focus without stealing the keyboard (only text-entry inputs,
`textarea`, `select` and contenteditable hosts keep keystrokes). Notes open the gate and drive
the velocity source, exactly like the Gate button — but they are *transient*: nothing is
written into the patch, so playing never marks it "Custom" or lands in a saved file.
Keystrokes cannot carry velocity, so keyboard notes use the **Key velocity** setting
(0.79 ≈ MIDI 100); a **MIDI device** (Web MIDI, Chrome/Edge/Firefox — not Safari) supplies its
own note and velocity. Monophonic with last-note priority, and every note is released on blur
or when the tab hides, so the envelope can never be left stuck at sustain.

**Audio preview.** Off by default and silent until you switch it on (so no autoplay warning
ever appears). Pick the FUN that drives it, then the **destination** it drives — level
(amplitude), pitch (detune) or filter cutoff — and one **Drive** amount for how hard it
pushes: 0 parks the destination at its base value, 1 is the full range (all of Level, ±1
octave of detune, ±4 octaves of cutoff). Only the selected destination moves, so switching
destination answers "what does this FUN do to that parameter?" without any other route
getting in the way. The carrier is A440 by default, so a `y` of 0 on the pitch destination
sounds the reference pitch (a 440 reset chip sits next to the slider). The path is
`oscillator → biquad (allpass unless cutoff is the destination) → gain (0 while off) →
compressor limiter → output`, so a feedback FUN can never clip harshly and the gain can never
exceed the Level slider. It goes silent whenever the tab is hidden — the engine clock is
`requestAnimationFrame`-driven, so the signal is frozen then and a held value would just drone.
**Carrier follows note** makes it sound the pitch you actually play (A4 = 440 Hz), and that
pitch *latches*: it holds through the release tail and stays put until you move the Carrier
slider, which hands control back to the slider. A440 is the at-rest default, before the first
note. A **PANIC** button sits next to the title: one click mutes immediately and drops any held
keys (all-notes-off), keeping every setting — no hunting for the toggle when a patch gets loud.

## What it models

**49 FUN equations**, grouped exactly as chapter 16 groups them: weighted sums,
multipliers, rectified, compare, `Quantize b to a`, `lowpass`/`hipass`, `b / (1 - a)`,
recursive (`a(b-y)`, `(a + b)^2`), `sin`/`cos`/`tri`, the five warps (`warp1`–`warp4`,
`warp8`), `a AND b` / `a OR b`, the six sawtooth LFOs, the five chaotic LFOs, the four
sample/track equations and the five diode variants.

**Hardware behaviour that the model reproduces**

| Behaviour | Source | Implementation |
| --- | --- | --- |
| FUNs are re-evaluated every **20 ms**; `y` starts at 0 | p.16-8 | 1 ms engine tick, outputs latched every 20th tick (`CONTROL_DIVIDER`) |
| Evaluation order is **FUN1 → FUN4** | p.16-16 | Slots evaluated in order; a FUN used as an input reads the *previous* value unless it is earlier in the chain, which costs one cycle of delay |
| TRUE means **greater than +.5** | pp.16-12/16-13 | `isTrue()` in `src/engine/math.ts` |
| `OFF = 0`, `ON = +1` | p.16-12, p.16-15 | `off` / `on` sources |
| `a * 10^b` is really `a × 10^(2b) / 100` | p.16-5 | `a_times_10_pow_b` |
| `Quantize b to a` step count depends on **input b's polarity** | p.16-6 table | 1…16 steps unipolar, 1…8 bipolar; sources carry a `bipolar`/`unipolar` tag |
| The six `ramp(f=…)` equations are **free-running sawtooth LFOs** (25 × the combination, sign = direction) | p.16-13 | Phase advances every 1 ms tick so the waveform stays smooth |
| `warp3` XORs the 16-bit values, `warp4` compares b with its previous value, `warp8` wraps | pp.16-11/16-12 | Implemented; curves that the manual only describes are flagged `precision: 'approximate'` |

Every output is clamped to `[-1, +1]`, and `NaN`/`Infinity` collapse instead of
propagating. Equations that do not exist on the instrument (extra comparators, gate XOR,
triggered ramps, unlisted mixers) are deliberately **not** in the list.

## Architecture

```
src/
├── engine/                 # pure math: no React, no DOM, no Web Audio
│   ├── types.ts            # SignalSourceId, FunState, FunDefinition, FunEquationId (49 ids)
│   ├── constants.ts        # 1 ms tick, 20 ms control interval, buffer capacity
│   ├── math.ts             # clamping, ±2 wrap, logic threshold, int16 helpers
│   ├── funDefinitions.ts   # labels, descriptions, categories, provenance per equation
│   ├── funEquations.ts     # the 49 implementations
│   ├── funCatalog.ts       # joins the two above; category groups; default patch
│   ├── sources.ts          # LFOs, GPhas1, ADSR, controllers
│   ├── synthModels.ts      # per-model equation availability + source polarity table
│   ├── presets.ts          # hardware-plausible example patches
│   ├── engine.ts           # FunEngine: fixed-rate evaluator + ring buffers
│   └── __tests__/          # 57 tests: catalog, sources, engine, presets, patch files
├── audio/                  # the only code that touches Web Audio
│   ├── mapping.ts          # pure y → level / detune / cutoff mappings (unit tested)
│   ├── preview.ts          # oscillator → biquad → gain (0) → compressor → destination
│   └── __tests__/          # 29 tests: mappings + graph wiring against a fake context
├── input/                  # note input, pure: keys, note stack, patch overlay
│   ├── notes.ts            # note names, A440 tuning, velocity conversion
│   ├── keyMap.ts           # event.code → semitone (piano rows), octave shift
│   ├── noteStack.ts        # monophonic last-note priority
│   ├── overlay.ts          # held note → effective SourcesConfig (never mutates the patch)
│   ├── focus.ts            # which keystrokes belong to a field rather than the keyboard
│   └── __tests__/          # 21 tests
├── midi/                   # Web MIDI behind an injectable access object
│   ├── midiMessage.ts      # note on/off parsing; CC, pitch bend, clock ignored
│   ├── webMidi.ts          # attach / statechange / detach
│   └── __tests__/          # 12 tests
├── components/             # HeaderBar, SourcesPanel, NotePanel, AudioPanel, FunRack/FunCard, Oscilloscope
├── hooks/useEngineLoop.ts  # requestAnimationFrame → engine.advance() → draw
├── hooks/useAudioPreview.ts # rAF → engine.snapshot() → preview; owns the on/off toggle
├── hooks/useNoteInput.ts   # keyboard + MIDI → note stack → overlay
└── styles/themes.css       # studio (default) and retro (LCD) token sets
```

React holds **configuration only**. The engine lives in a `useState` instance, keeps its
state in plain objects and `Float32Array` ring buffers, and is driven from a single rAF
loop. Numeric readouts are refreshed at 15 Hz so 60 fps rendering never waits on React.

## Adding an equation or a synth model

1. Add the id to `FunEquationId` in `src/engine/types.ts`, then an implementation in
   `funEquations.ts` and a metadata entry in `funDefinitions.ts` (the compiler rejects a
   mismatch between the two).
2. Tag `models: [...]` with the instruments the equation is confirmed on.
3. Add tests: boundary inputs, clamping, any stateful behaviour, and a citation check.
4. Record the manual page in `docs/fun-research.md`.

## Deployment

Every push to `main` builds and publishes to GitHub Pages through
[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml); lint, typecheck and the
test suite must pass before anything is published. The workflow enables Pages itself
(`configure-pages` with `enablement: true`), so no manual setup is needed on a fresh fork.

Project pages are served from a sub-path, so the workflow builds with
`BASE_PATH=/FUN-visualizer/`; local development and `npm run build` stay at the site root.
A custom domain later only needs the `CNAME` file and that variable removed.

## Status / roadmap

- [x] K2000/K2500 equation set, sources, engine, UI, presets, persistence
- [x] Audio preview (optional, muted by default: one FUN drives one destination — level,
      pitch or filter cutoff — with a single Drive amount; `src/audio/mapping.ts` for the
      maths, `src/audio/preview.ts` for the graph)
- [ ] Per-card sparklines
- [ ] K2600 / K2661 / K2700 / K20 Series / PC3 / PC4 equation sets (need manuals or the
      free desktop editors' FUN dropdowns)

## License

MIT — see [LICENSE](LICENSE).

The Kurzweil manuals used as reference are **not** distributed with this repository or
with the built site: nothing under `RESOURCES/` is tracked, and `docs/fun-research.md`
cites what was transcribed rather than reproducing it.

Not affiliated with or endorsed by Kurzweil Music Systems. V.A.S.T. and Kurzweil are
trademarks of their respective owners.
