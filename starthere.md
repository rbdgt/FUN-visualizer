# Start here

A browser oscilloscope for the **FUN** (function) system inside Kurzweil's V.A.S.T.
synthesis engine: four chainable slots, two control inputs each, evaluated on a clock that
matches the hardware (1 ms tick, 20 ms FUN latch) and drawn as live traces.

- **Live app:** https://rbdgt.github.io/FUN-visualizer/
- **Repo:** https://github.com/rbdgt/FUN-visualizer
- **Licence:** MIT — see [LICENSE](LICENSE). Not affiliated with Kurzweil Music Systems.
- **State of play / next steps:** [handoff.md](handoff.md)

## Run it

```bash
node -v          # 20.19+ or 22.12+ (see .nvmrc)
npm ci
npm run dev      # http://localhost:5173
```

| Command | Must be |
| --- | --- |
| `npm run dev` | UI with hot reload |
| `npm run typecheck` | `tsc` strict, no errors |
| `npm test` | 125 Vitest tests, all passing |
| `npm run lint` | ESLint clean |
| `npm run build` | `dist/` budget: 100 kB gzipped JS+CSS (~88 kB today, enforced by CI) |

All five are green as of commit `16ac37d`. If any are red, fix that before adding features.

## Where things live

| Path | What it holds |
| --- | --- |
| `src/engine/types.ts` | Domain types: `SignalSourceId`, `FunState`, `FunDefinition`, the 49-member `FunEquationId` union |
| `src/engine/funEquations.ts` | The 49 implementations (pure math) |
| `src/engine/funDefinitions.ts` | Labels, descriptions, categories, per-model availability, `source` page, `verified`, `precision` |
| `src/engine/funCatalog.ts` | Joins the two tables, category grouping, default patch |
| `src/engine/sources.ts` | LFO 1/2, GPhas1, ADSR, velocity, controllers |
| `src/engine/engine.ts` | `FunEngine`: fixed-rate evaluator, ring buffers, snapshot |
| `src/engine/presets.ts`, `patchFile.ts` | Example patches; patch save/load format with validation |
| `src/lib/controlScale.ts` | Linear/log slider mapping, step snapping |
| `src/components/` | `HeaderBar`, `SourcesPanel`, `AudioPanel`, `FunCard`/`FunRack`, `Oscilloscope`, shared `controls` |
| `src/audio/` | Optional Web Audio preview: `mapping.ts` (pure y → level/detune/cutoff, one destination at a time) and `preview.ts` (oscillator → biquad → gain 0 → compressor) |
| `src/input/` | Note input (pure): `notes.ts` (A440 tuning, velocity), `keyMap.ts` (keyboard rows), `noteStack.ts` (last-note priority), `overlay.ts` (note → effective sources, never the patch), `focus.ts` (which keystrokes belong to a field) |
| `src/midi/` | `midiMessage.ts` (note on/off parsing) and `webMidi.ts` (device access behind an injectable interface) |
| `src/hooks/useEngineLoop.ts` | rAF → `engine.advance()` → draw |
| `src/hooks/useAudioPreview.ts` | rAF → `engine.snapshot()` → preview; owns the muted-by-default toggle |
| `src/hooks/useNoteInput.ts` | Keyboard + MIDI → note stack; releases everything on blur/hide |
| `src/hooks/useIsNarrow.ts` | `matchMedia` at Tailwind's `lg` breakpoint: panels only collapse in the stacked layout |
| `src/styles/themes.css` | `studio` (dark) and `retro` (light LCD) tokens |
| `docs/fun-research.md` | Provenance: what was transcribed, and every open question |
| `.github/workflows/deploy.yml` | Build, gate on tests, publish to Pages |

## Six rules that must not be broken

1. **Bipolar range.** Every signal is `[-1, +1]`; sanitise `NaN`/`Infinity` and clamp outputs.
2. **Deterministic clock.** The engine ticks at 1 ms; FUN outputs latch every 20 ms, because
   the hardware evaluates them every twenty milliseconds. Never let rendering rate affect maths.
3. **`src/engine` stays pure.** No React, DOM or Web Audio imports there — it must run in Node.
4. **Order matters.** FUN1 → FUN4 each tick; a FUN used as another FUN's input reads its
   *previous* value, which costs one evaluation cycle.
5. **Only real hardware equations.** Everything in the registry exists on the instrument.
   If you cannot cite a manual page, mark `precision: 'approximate'` and say so in
   `docs/fun-research.md`. Nothing invented gets in.
6. **Colours come from tokens.** No hard-coded hex in components; add tokens to
   `themes.css` so both themes keep working.

## Making a change safely

1. Engine/equation change → write the test first in `src/engine/__tests__/`, then implement.
2. UI change → check **both** themes, and keep numbers in `.tabular` so readouts do not jitter.
3. New/changed equation → update `funDefinitions.ts` (label, `source`, `verified`,
   `precision`) **and** `docs/fun-research.md`.
4. Commit with a conventional prefix (`feat:`, `fix:`, `build:`, `chore:`, `refactor:`) and a
   body that explains *why*.
5. Push to `main` = deploy. That is intentional; the workflow refuses to publish a red build.

## Deployment

`push → .github/workflows/deploy.yml → lint + typecheck + test → npm run build → Pages`

- Pages **Source** must be `GitHub Actions` (Settings → Pages). The workflow can enable it
  itself (`configure-pages` with `enablement: true`).
- The build receives `BASE_PATH=/<repo>/` because project pages live under a sub-path; local
  builds use `/`. Never hard-code the base.
- The `Bundle budget` step fails the build when gzipped JS+CSS passes 100 kB. Pages serves one
  static bundle, so that number is the first-load cost — raise it on purpose, not by drift.
- Pull requests run the same lint/typecheck/test/build/budget gate, but the deploy job is
  skipped unless the event is a push to `main`, so a PR can never publish.
- Deploys take ~40 seconds. Check the Actions tab, not just the URL.

## Traps that already cost time

- **Favicons are cached by URL.** Changing the artwork is not enough; the file is `icon.svg`
  precisely because browsers refuse to refetch a favicon at an unchanged URL.
- **`RESOURCES/` is gitignored** (Kurzweil manuals). Anything you want published must be
  copied into `docs/` — that is why the screenshot lives in `docs/screenshot.png`.
- **`git-filter-repo` is not installed.** History rewrites here use
  `git rebase --root --exec 'git commit --amend --no-edit --reset-author'`.
- **`npm run build` also type-checks** (`tsc -b`), so a type error fails the build too.
- **Never `git push --mirror`**: local `refs/cline/checkpoints/*` snapshots include the
  untracked manuals.
- **The default Node here (21.6.1) is below Vite 8's floor.** `fnm install 22` (v22.23.5),
  then prepend `%APPDATA%\fnm\node-versions\v22.23.5\installation` to `PATH` —
  `fnm exec --using=22 -- npm …` dies with "Can't spawn program" because it will not
  launch the `npm.cmd` shim.
- **`git push` looks like it failed in PowerShell.** Git writes `To https://…` progress to
  stderr, which the shell turns into a red error record with exit code 1; confirm with
  `git rev-parse HEAD` vs `git rev-parse origin/main` instead of trusting the exit code.

## Where the domain truth lives

- Kurzweil **K2500 Performance Guide, chapter 16** (printed pages 16-2 … 16-16) is the source
  for the equation set, the 20 ms rate, the `> +.5` logic threshold and the FUN ordering.
- The PDFs are **not** in the repo; `docs/fun-research.md` records what came from which page,
  plus every approximation and open question. Read it before "fixing" a curve.
