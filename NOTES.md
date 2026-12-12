# Tefitzco Calc: development notes

A free, open-source (MIT) engineering calculation notebook with units, for
students. Static site, no backend, no accounts, no tracking. Target hosting:
Cloudflare Pages at calc.tefitzco.com.

## Status

- **Stage 1** (done): calculation engine with units, minimal UI.
- **Stage 2** (done): user functions, constants with units, typeset math
  (KaTeX), optional substitution steps, vectors and tables, numerical solve.

### What exists

- **Engine** (`src/engine/`), pure TypeScript with no DOM code:
  - `notebook.ts`: a notebook is a list of lines, evaluated top to bottom;
    each line sees the variables and functions defined above it. Line kinds:
    note, assignment, expression, function definition, solve, table.
    `evaluateNotebook(lines, settings)` is pure, so the UI re-runs it on every
    keystroke. Each result carries plain text (`display`), LaTeX (`tex`), the
    LaTeX with values substituted (`texSteps`), and table data.
  - `literals.ts`: finds quantity literals (`4.7 kΩ`, `9.81 m/s^2`, `30°`,
    and `[1, 2] kΩ` for vectors).
  - `evaluate.ts`: walks the parse tree, checks dimensions, runs built-in and
    user functions, handles vectors, ranges, indexing and `to` conversions,
    and writes plain-language errors.
  - `solve.ts`: numerical solver for one equation in one unknown.
  - `tex.ts`: parse tree to LaTeX, with optional substitution of values.
  - `format.ts`: significant figures, notation, choosing the unit to show,
    shared units for vectors and table columns; text and LaTeX output.
  - `constants.ts`: π, e, g, c, ε0, µ0, kB, q.
  - `units.ts`: unit-name normalization (Ω, µ, °C...), dimension table with
    plain names ("voltage", "resistivity"...), pretty printing.
- **UI** (`index.html`, `src/main.ts`, `src/style.css`): one text input per
  line with its typeset version beside it (stacked on narrow screens), error
  under the line that caused it, a table under `table(...)` lines, and a
  **Steps** button on every line that has values to substitute. Enter splits
  a line, Backspace at the start joins it with the line above, ↑/↓ move.
  Settings: significant figures and notation. Notebook, settings and the
  per-line Steps choice are saved in `localStorage` on this device only.
  Light and dark themes follow the system.
- **Tests** (`tests/`, 208 cases): Stage 1 physics, conversions, prefixes,
  display and dimension errors; plus built-in and user functions, constants
  (values, display, shadowing), vectors, ranges, indexing, tables, the solver
  (units inferred or from the guess, transcendental equations, no-solution
  and pole cases), and rendering (LaTeX for names, fractions, exponents,
  units, substitution steps, and KaTeX strict-mode rendering of a realistic
  notebook).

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
- `f(x) = x^2 + 1` or `P(V, R) = V^2 / R` defines a function. Its formula may
  use its parameters and anything defined above it; it uses the values from
  where it was defined (a later `R = ...` does not change it). Functions may
  call other functions defined above, but not themselves.
- Vectors: `[1, 2.2, 4.7] kΩ` (a unit after `]` applies to every value) or
  `[1 kΩ, 470 Ω]`. Ranges: `start:end` or `start:step:end`, with units
  (`0 s:0.5 s:3 s`; with no step it steps by 1 of the start's unit). `v[2]` is
  the 2nd value (counting from 1). Arithmetic and one-value functions work
  element by element; a scalar is used with every element.
- `table(t, V_C(t), 2 * t)` shows the columns side by side, each with one
  unit in its header. A scalar column is repeated.
- `solve <left> = <right> for x` solves numerically and defines `x` for the
  lines below; `... for x near 5 V` gives a starting guess (and the unit).
- `u` may be typed for µ and `ohm` for Ω.
- Built-in functions: sqrt, abs, sin, cos, tan, asin, acos, atan, atan2,
  sinh, cosh, tanh, exp, ln, log (base 10), log10, log2, min, max, sum, mean,
  length, dot, cross, norm, round, floor, ceil. Inverse trig returns an angle
  in rad, so `atan(1) to deg` gives 45°. min, max, sum and mean take several
  values or a vector.
- Constants: `pi`/`π`, `e`, `g` = 9.80665 m/s², `c` = 299 792 458 m/s,
  `eps0`/`ε0` = 8.8541878188×10⁻¹² F/m, `mu0`/`µ0`/`μ0` = 1.25663706127×10⁻⁶ H/m
  (CODATA 2022), `kB` = 1.380649×10⁻²³ J/K, `q` = 1.602176634×10⁻¹⁹ C (exact SI
  values). A variable of the same name replaces the constant.
- Names: `R_1` and `R1` both show as R with subscript 1; `V_in` shows "in"
  upright as a label; Greek letter names (`tau`, `rho`, `omega`, `Delta`) and
  Greek characters show as Greek letters. Other multi-letter names show as
  one italic word.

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

### Typeset math (Stage 2)

- **KaTeX** (MIT) renders the LaTeX; it is fast and works offline once
  loaded (fonts are bundled by Vite, no CDN). We generate the LaTeX ourselves
  from math.js's parse tree (`tex.ts`) rather than using math.js's `toTex`,
  so that unit literals, subscripts, Greek names, our function names and the
  substitution step all come out the way we want.
- Rules: division becomes `\frac` (brackets the person typed around a
  numerator or denominator are dropped, since the fraction bar implies
  them); inside an exponent a slash is used instead, so `e^{-t/τ}` stays
  readable. Products of names are juxtaposed (`ρL`); a dot is used next to
  numbers and quantities. Units are upright (`\mathrm`). Lines are rendered
  in display style. A line that is just a value (`R_1 = 4.7 kΩ`) is not
  followed by a repeated `= 4.7 kΩ`.
- **Substitution steps** (`texSteps`): the same formula with every variable
  replaced by its value, and constants with units (g, c, ε0...) too; π and e
  stay as symbols. Values with units or negative values get brackets where
  needed (under a power, after a minus, in a product). The engine always
  computes this; the UI shows it only on lines where Steps is switched on,
  so it is optional per line, and saved with the notebook.
- The typeset formula is still shown when the line has an error (only the
  result is missing), so the person can see how their input was read.

### Vectors, tables and functions

- Vectors are one-dimensional and arithmetic is **element by element**,
  including `*` (for a dot product use `dot()`). This keeps the common
  student use, "a list of values through a formula, then a table", simple.
- A vector is shown with one shared unit chosen from its largest element
  (`[0, 0.5, 1] s`); a vector typed with a unit is shown in that unit.
- User functions capture the variables above them when defined (lexical
  scope), like the rest of the notebook: what you see above is what is used.
  Every name in the formula is checked when it is defined, so mistakes show
  on the definition line rather than at every call.

### Solver

It is a **numerical** solver, not algebra, and finds one root of
left − right = 0:
- With `near <guess>`: secant method from the guess; if that fails, the scan
  below, taking the root closest to the guess.
- Without a guess: evaluate at about 500 points from ±10⁻¹⁵ to ±10¹⁵ (and 0),
  find sign changes, refine each by bisection, and prefer the positive root
  closest to 1 in magnitude (most engineering quantities are positive).
- A root is accepted only if the residual is tiny compared with the size of
  the two sides (or with the residual where the search started, for
  `... = 0`). This rejects sign changes at poles, e.g. `1/x = 0`.
- The unknown's unit comes from the guess. With no guess we try a plain
  number and then each named quantity (length, voltage...) and keep the
  first that makes both sides the same kind of quantity.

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
- The bundle is about 275 KB gzipped (math.js in full, plus KaTeX).
- The solver finds one root, not all of them. When there are several, give
  a guess near the one you want. Roots that touch zero without crossing it
  are found only when the secant step reaches them (it does for (x − 2)² = 0).
- No matrices yet; vectors are one-dimensional.
- `rho` and `ρ` render the same but are different variables.
- Substitution shows values with the display settings (4 significant figures
  by default), so the plugged-in numbers are rounded; the result is computed
  from the full-precision values.

## What is next

- **Bundle size**: a custom math.js build with only the factories we use
  (parse, Unit, arithmetic, trig), and loading KaTeX fonts on demand.
- **Errors with position**: underline the part of the line that caused the
  error, not the whole line.
- **User-defined units** in the notebook (e.g. `unit kip = 1000 lbf`), using
  math.js `createUnit`.
- **Steps**: a "show steps on all lines" switch; a further step that shows
  the units being combined; expanding a user function's body.
- **Editor**: drag to reorder, undo/redo across lines, rich text notes,
  autocomplete for names and units.
- **Files**: save/open notebooks as plain text files, share by URL fragment
  (no server), print/PDF layout with the typeset lines.
- **More maths**: matrices, plots of a function or table, systems of
  equations, complex numbers (AC circuits), all roots of a polynomial.
- **Display**: per-line "show in" unit preference, a temperature difference
  unit, choosing whether angles count as dimensionless.
- **Deployment**: Cloudflare Pages project, `_headers` with a strict CSP.
