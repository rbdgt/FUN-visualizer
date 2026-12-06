# FUN research notes

Provenance for every equation in the registry, plus the questions that are still open.
The rule for this project: **nothing ships that is not on the real instrument**, and
anything that is on the instrument but not fully documented is marked
`precision: 'approximate'` in `src/engine/funDefinitions.ts`.

## Sources

| File | What it is | Status |
| --- | --- | --- |
| `RESOURCES/K25 Performance Guide.pdf` | Kurzweil K2500 Performance Guide, 442 pp. Chapter 16 "FUNS" (printed pp. 16-2 … 16-16) documents the complete equation set, graphs, the 20 ms control rate and the FUN1→FUN4 order. | **Transcribed** — the source of all 49 entries. |
| `RESOURCES/FUNs_part1.pdf`, `RESOURCES/FUNs_part2.pdf` | Brian Cowell, "FUNs parts 1 & 2" tutorial for the K2 series (1999). Programmed walkthroughs, not a reference list. | **Used for cross-checks only** — confirms K2000 shares `Quantize b to a`, `\|a+b\|`, GPhas1 and the p.16.7 step table. |
| K2700 Musician's Guide (PDF + ePub) | `kurzweil.com/product/k2700` → DOWNLOADS | Not obtained yet. |
| K20 Series Musician's Guide Rev 004b (PDF + ePub) | `kurzweil.com/product/k2088` → DOWNLOADS | Not obtained yet. |
| K2000 manual ch.16 | Not in the repo | Not obtained yet. |
| PC3 documentation | — | Not obtained yet. |

## Hardware facts taken from chapter 16

- **Control rate 20 ms.** "Every 20 milliseconds, the K2500 takes the current value of y,
  runs the equation, calculates a new value of y" (p.16-8). "The first value for y is
  always 0."
- **Evaluation order** FUN1 → FUN4, and a FUN used as another FUN's input is read at its
  **previous** value, costing one evaluation cycle (p.16-16).
- **Logic threshold** is `> +.5`, not `> 0` (pp.16-12, 16-13).
- **Constants** OFF = 0, ON = +1 (p.16-12 `warp4`, p.16-15 Diode).
- **`a * 10^b` is really `a × 10^(2b) / 100`** (p.16-5 output table).
- **`Quantize b to a`** step counts depend on input b's polarity: 1..16 steps unipolar,
  1..8 bipolar, `a ≤ .0625` = "1 (no effect)" (p.16-6 table).
- **The six `ramp(f=…)` equations are free-running sawtooth LFOs**, frequency = 25 × the
  combination; positive = rising, negative = falling; distorted above ~10 Hz (p.16-13).
  There is no reset/sync input.
- **`warp3` is a bitwise XOR** of the 16-bit representations (p.16-11).
- **`warp4` is a period inverter**: `if |b − prevB| > a` then `b × −1` (p.16-12).
- **`warp8` = `a × b × 8`**, wrapped into ±1 rather than clipped (p.16-12).
- Only **`warp1`…`warp4` and `warp8`** exist on the K2500 — five warps, hence "the next
  five equations". `warp5`, `warp6`, `warp7` are **not** in this manual and are therefore
  not in the registry.

## Open questions

1. **`warp8` wrap rule.** The p.16-12 table: `-4.2→-.2`, `-.6→-.6`, `.4→.4`, `2.6→.6` all
   match a plain ±2 wrap, but `-7.4→.4`, `-1.8→.8`, `1.2→-.2`, `5.4→-.4` do not
   (a ±2 wrap predicts `.6`, `.2`, `-.8`, `-.6`). Possible transcription damage in the
   source PDF, or a different fixed-point behaviour. We implement the ±2 wrap and test the
   four consistent rows.
2. **`warp1` / `warp2` / `warp3` transfer curves.** Chapter 16 describes them only in
   words ("saw in → triangle out", "slant square", "XOR of the binary values") and shows
   graphs. The curves here are fitted, not transcribed.
3. **`lowpass(f=a,b)` / `hipass(f=a,b)` cutoff mapping.** Four graphs, no formula. The
   cutoff curve `2 × 10^(1.5a)` Hz is fitted so that a = +1 tracks almost instantly and
   a = −1 is very slow.
4. **`ramp(f=a * 10^b)`.** The ramp section says "10 is raised to the power of b"; the
   standalone `a * 10^b` equation is `a × 10^(2b) / 100`. We use the literal ramp wording
   so the LFO frequency stays usable.
5. **`Quantize b to a` level mapping.** Step *counts* are transcribed; how b snaps to
   levels is inferred (equal divisions, first boundary at 1/steps of the range, per the
   Cowell tutorial's 1/16 example).
6. **K2000 membership** of the 49 equations is inferred from shared page numbers and
   equation names, not transcribed from the K2000 manual.
7. **K2600 / K2661 / K2700 / K20xx / PC3 / PC4 / Forte** equation sets are unknown. The
   fastest source will be the FUN dropdown in each model's free desktop SoundEditor, or
   the `.epub` Musician's Guides (searchable text, no OCR needed).

## How to add a model

1. Transcribe that model's FUN list (page numbers + exact labels).
2. Add the model id to `SynthModelId` in `src/engine/types.ts` and to `SYNTH_MODELS` in
   `src/engine/synthModels.ts` (with `funSetStatus`).
3. Set `models: [...]` on each equation that model has; add new equations to
   `FunEquationId`, `FUN_DEFINITIONS` and `FUN_IMPLEMENTATIONS` (the compiler enforces
   that the last two stay in sync).
4. Add the model's quirks to the source table above.
