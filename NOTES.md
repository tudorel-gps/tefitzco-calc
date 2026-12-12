# Tefitzco Calc: development notes

A free, open-source (MIT) engineering calculation notebook with units, for
students. Static site, no backend, no accounts, no tracking. Target hosting:
Cloudflare Pages at calc.tefitzco.com.

## Status: Stage 1 (calculation engine + minimal UI)

### What exists

- **Engine** (`src/engine/`), pure TypeScript with no DOM code:
  - `notebook.ts`: a notebook is a list of lines. Each line is empty, a note
    (`# text`), an assignment (`R1 = 4.7 kΩ`) or an expression (`V / R1`).
    Lines are evaluated top to bottom; each sees the variables above it.
    `evaluateNotebook(lines, settings)` is pure, so the UI just re-runs it on
    every keystroke.
  - `literals.ts`: finds quantity literals (`4.7 kΩ`, `9.81 m/s^2`, `30°`).
  - `evaluate.ts`: walks the parse tree, checks dimensions, runs functions,
    handles `to` conversions, and writes plain-language errors.
  - `format.ts`: significant figures, notation, and picking the unit to show.
  - `units.ts`: unit-name normalization (Ω, µ, °C...), dimension table with
    plain names ("voltage", "capacitance"...), pretty printing.
- **UI** (`index.html`, `src/main.ts`, `src/style.css`): one text input per
  line, result on the right, error under the line that caused it. Enter splits
  a line, Backspace at the start joins it with the line above, ↑/↓ move between
  lines. Settings: significant figures (2–10) and notation (auto / engineering
  / scientific). The notebook and settings are saved to `localStorage` on this
  device only. Light and dark themes follow the system.
- **Tests** (`tests/`, 91 cases): Ohm's law, power, series/parallel R, RC time
  constant and cutoff frequency, capacitor charging, kinetic/potential energy,
  force, pressure, conversions (speed, length, energy, pressure, power, time,
  temperature, angle), SI prefixes, display rules, sig figs and notation, and
  error cases (V + A, m − s, number + quantity, bad conversions, trig of a
  length, log of a voltage, unknown names, a variable defined lower down,
  knock-on errors, division by zero, syntax errors).

### How to run

```
npm install
npm run dev        # local dev server with live reload, http://localhost:5173
npm test           # run the unit tests once (npm run test:watch to keep watching)
npm run build      # type-check and build the static site into dist/
npm run preview    # serve the built dist/ locally, http://localhost:4173
```

Cloudflare Pages settings: build command `npm run build`, output directory
`dist`. `vite.config.ts` sets `base: './'` so the build also works from a
sub-path.

## How a line is written

- `name = expression` defines a variable. Names are letters (Latin or Greek),
  digits and `_`, starting with a letter: `R1`, `τ`, `V_in`.
- A unit goes **straight after a number**: `10 mA`, `9.81 m/s^2`, `30°`,
  `20 °C`. Anywhere else a name is a variable. So `V = 12 V`, `m = 2 kg`,
  `h = 3 m` all work, and `m * g * h` uses the variables.
- Inside a unit, `*` `/` `·` join parts only with **no spaces** around them:
  `5 km/h` is a speed; `5 km / h` is 5 km divided by the variable `h`.
- A bare unit name with no number before it is not a unit: `V / 2` with no
  variable `V` is an error that says to write `1 V`.
- `expr to unit` converts: `5 km/h to m/s`, `τ to ms`, `100 °C to °F`.
- `#` starts a note line; after a calculation it starts a comment.
- `u` may be typed for µ and `ohm` for Ω.
- Functions: sqrt, abs, sin, cos, tan, asin, acos, atan, atan2, sinh, cosh,
  tanh, exp, ln, log (base 10), log10, log2, min, max, round, floor, ceil.
  Constants: `pi`, `π`, `e` (a variable of the same name takes priority).
  Inverse trig returns an angle in rad, so `atan(1) to deg` gives 45°.

## Decisions

### math.js: what it covers and what it doesn't

I tested math.js 15.3 (Apache-2.0) against the requirements before choosing.

| Requirement | math.js out of the box |
|---|---|
| Expression parsing (precedence, functions, implicit multiplication) | Yes, good |
| SI base and derived units (V, A, Ω, F, H, W, J, N, Pa, Hz, C, Wb, T, S) | Yes |
| SI prefixes (mA, kohm, uF, MPa, GHz...) | Yes, with ASCII names only |
| `µF`, `μF`, `kΩ`, `°C`, `°` | **No**: `kΩ` is "undefined symbol", `µF` a syntax error |
| Conversion with `to` | Yes (`5 km/h to m/s`) |
| Temperature (°C, °F, K, offsets) | Yes (`degC`, `degF`) |
| Angle units, trig with degrees | Yes (`sin(30 deg)`) |
| Non-SI units (h, min, psi, hp, bar, kWh, mi, in, lbf...) | Yes, many |
| User-defined units | Yes (`createUnit`); not exposed in the UI yet |
| Dimension errors | Detected, but the message is just "Units do not match" |
| Variables vs units | **Clash**: a variable named `V`, `m`, `h` or `t` collides with volt, metre, hour, tonne; an undefined name silently becomes a unit |
| Choosing a display unit | **Poor** for our use: `1 kohm * 1 uF` prints as `2.78e-7 h` |
| Significant figures / engineering notation | Partial (`format` has `precision` and `notation: 'engineering'`, no SI-prefix choice) |

**Choice: use math.js as the parser and unit library, but not its evaluator
or formatter.** Writing a units database with correct conversion factors,
offsets and prefixes is the part most likely to have bugs, and math.js already
does it well. The gaps are all about how text is read and shown, which we
control with a thin layer:

1. **Unit literals** (`literals.ts`): before parsing, `number unit` is replaced
   by a placeholder that holds a ready-made math.js `Unit`. This is where
   Ω/µ/° are normalized and where the "a unit only comes after a number" rule
   lives, which removes the variable/unit clash.
2. **Our own tree walk** (`evaluate.ts`) over math.js's parse tree, instead
   of `math.evaluate`. Names resolve only to variables and constants. Before
   every `+`/`-` we compare dimension vectors and, if they differ, say what
   each side is: "Can't add a voltage (5 V) and a current (2 A)". Functions
   are our own list with argument checks (trig needs an angle or a plain
   number, ln/exp need a plain number).
3. **Our own display** (`format.ts`): see below.

The `predictable: true` math.js option is on, so `sqrt(-4)` gives NaN (which
we report as "no real-number result") rather than a complex number.

### Display rules

In order:
1. `to unit` shows exactly that unit.
2. A line that is just a literal (`R1 = 4.7 kΩ`) shows as typed, unless it
   would need an exponent (`1e-12 F` shows as `1 pF`).
3. If the result carries a single non-SI unit, keep it: `2 h + 30 min` is
   `2.5 h`, `20 °C + 5 °C` is `25 °C`, `5 cm^2 * 2` is `10 cm²`.
4. Otherwise find the named quantity by dimension (voltage → V, capacitance →
   F, energy → J...) and, in auto notation, pick the SI prefix that puts the
   number between 1 and 1000: `12 V / 4.7 kΩ` is `2.553 mA`. Time is never
   shown in ks and mass never above kg; compound units (m/s, m²) get no prefix.
5. If no named quantity matches, show SI base units: `6 kg·m`.

Numbers use 4 significant figures by default with trailing zeros removed.
Auto notation shows plain decimals from 0.001 to 999 999 and `×10ⁿ` outside.
Engineering notation uses the unprefixed unit and exponents that are multiples
of 3 (`2.553×10⁻³ A`); scientific uses one digit before the point.

### Other decisions

- `log` is base 10 and `ln` is natural log, as in most engineering texts.
- Errors on one line do not stop the lines below. A line that uses a failed
  variable says which line to fix, and a variable used before it is defined
  says which line defines it.
- Everything is recalculated on each change. The engine is pure and a
  notebook is small, so this is simpler and cannot get out of step.

### Known limitations

- Angles are a separate dimension (as in math.js), so `r * θ` gives `m·rad`
  rather than `m`. Using `θ` as a plain number of radians avoids it.
- Torque and energy share a dimension, so `N*m` results show as `J`; use
  `to N*m` to show it the other way.
- Frequency and `1/s` are not told apart (both show as Hz).
- `°C` arithmetic follows math.js: `20 °C + 5 °C = 25 °C` treats the second
  value as a difference. There is no separate "temperature difference" unit.
- `5 m/t`, with no spaces, reads `t` as tonne. Spaces around `/` mean the
  variable `t`. The help text says this.
- A unit after a constant is not read as a unit (`pi rad`); write `pi * 1 rad`.
- The bundle is about 190 KB gzipped because it imports all of math.js.

## What is next

- **Bundle size**: build a custom math.js instance from only the factories we
  use (parse, Unit, arithmetic, trig) to cut the bundle size a lot.
- **Errors with position**: underline the part of the line that caused the
  error, not the whole line.
- **User-defined units** in the notebook (e.g. a line `unit kip = 1000 lbf`),
  using math.js `createUnit`.
- **Editor**: rich line rendering (typeset fractions, subscripts like R₁),
  drag to reorder, undo/redo across lines, text blocks with simple formatting.
- **Files**: save/open notebooks as plain text files, share by URL fragment
  (no server), print/PDF layout.
- **More maths**: ranges and tables, simple plots, solving for a variable,
  vectors and complex numbers (AC circuits).
- **Display**: per-line "show in" unit preference, a temperature difference
  unit, choosing whether angles count as dimensionless.
- **Deployment**: Cloudflare Pages project, `_headers` with a strict CSP.
