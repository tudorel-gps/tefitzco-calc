# Tefitzco Calc: development notes

A free, open-source (MIT) engineering calculation notebook with units, for
students. Static site, no backend, no accounts, no cookies; visits are counted only
by Cloudflare Web Analytics, injected at the edge. Hosted on
Cloudflare Pages at https://calc.tefitzco.com.

## Status

- **Stage 1** (done): calculation engine with units, minimal UI.
- **Stage 2** (done): user functions, constants with units, typeset math
  (KaTeX), optional substitution steps, vectors and tables, numerical solve.
- **Stage 3** (done): plot cells drawn as our own SVG (axes with units and
  SI prefixes, grid, legend, cursor readout), CSV import into data tables,
  least-squares line fit with uncertainties, SVG and PNG export.
- **Stage 4** (done): notebook files, autosave, share links, printable
  report and Markdown export, five hand-checked example notebooks,
  English/Romanian UI, light/dark theme, keyboard shortcuts, accessibility
  pass, footer, third-party license notices, README, deploy notes.
- **Release preparation** (done, 2026-12-12): calculation error messages
  in Romanian, the GitHub link in one constant, README completed (local
  run, link setting, untested areas, deploy to calc.tefitzco.com). All
  tests and the production build pass. The repository is public at
  https://github.com/tudorel-gps/tefitzco-calc, deployed on Cloudflare
  Pages at https://calc.tefitzco.com.
- **Open-source foundations** (done, 2026-12-12): README for newcomers,
  CONTRIBUTING, CODE_OF_CONDUCT (Contributor Covenant 2.1), SECURITY,
  CHANGELOG (0.1.0), issue forms (bug, wrong calculation result, feature),
  PR checklist, FUNDING.yml placeholders, CI (lint, tests, build) with
  oxlint as the linter, AGENTS.md, docs/ECOSYSTEM.md. The shared skeleton
  for future tools is the separate `tool-template` repository.
- **Stage 5, tools for engineering students** (done, 2026-12-12 to
  2026-12-13), in this order, each committed and pushed when done:
  1. Complex numbers and phasors (done).
  2. Uncertainty propagation (done).
  3. Solving: linear systems, matrices (done).
  4. Numerical tools: integral, derivative, interpolation, min/max,
     statistics (done).
  5. Library of electronics formulas and templates (done).
  6. Notebook comfort: autocomplete, undo/redo, sections, table of
     contents, print layout (done).
  7. PWA: installable, works offline (done).

### What exists

- **Engine** (`src/engine/`), pure TypeScript with no DOM code:
  - `notebook.ts`: a notebook is a list of lines, evaluated top to bottom;
    each line sees the variables and functions defined above it. Line kinds:
    note, assignment, expression, function definition, solve, table, data
    (CSV) and plot. `evaluateNotebook(lines, settings, data)` is pure, so the
    UI re-runs it on every keystroke; `data[i]` is the CSV text attached to
    line i. Each result carries plain text (`display`), LaTeX (`tex`), the
    LaTeX with values substituted (`texSteps`), table data, and plot data.
  - `messages.ts`: every message the engine shows (errors, names of kinds
    of quantity), in English and Romanian.
  - `literals.ts`: finds quantity literals (`4.7 kΩ`, `9.81 m/s^2`, `30°`,
    and `[1, 2] kΩ` for vectors).
  - `evaluate.ts`: walks the parse tree, checks dimensions, runs built-in and
    user functions, handles vectors, ranges, indexing and `to` conversions,
    and writes plain-language errors.
  - `solve.ts`: numerical solver for one equation in one unknown.
  - `plot.ts`: reads a plot line, samples formulas, collects data series,
    and produces numbers ready to draw (axes, ticks, series, fits). No
    drawing code.
  - `axis.ts`: "nice" tick positions (1, 2, 5 × 10ⁿ) and the unit an axis is
    labelled in (SI prefix, or a power of ten).
  - `csv.ts`: CSV text to a table of columns, with units from the header.
  - `fit.ts`: least-squares straight line with standard uncertainties, and
    "(4.70 ± 0.05) kΩ" formatting.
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
  Settings: significant figures, notation and theme. The notebook is
  autosaved in `localStorage` on this device only. Stage 4 adds the File
  menu (new, open, save, share link, print, Markdown, import CSV), an
  examples menu, title/author/date fields, the language switch and a
  keyboard shortcuts dialog. A plot line shows its plot under
  the line with a cursor readout (pointer, or focus and ←/→) and Export
  SVG/PNG buttons. A `name = csv` line has a CSV box under it (paste, or
  open a file); **Import CSV…** in the header adds a table line and a plot
  of its second column against its first. CSV text is saved with the
  notebook in `localStorage`.
- **Stage 4 modules**:
  - `src/doc.ts`: the notebook document (title, author, date, settings,
    lines, Steps flags, CSV text), the `.tcalc.json` file format with
    validation and repair, file names, and share links (`#nb=...`).
    Errors are `DocError` codes so the UI can translate them.
  - `src/examples.ts`: the example notebooks, notes in both languages,
    formulas identical in both.
  - `src/markdown.ts`: notebook to Markdown (math as `$$...$$`, tables as
    Markdown tables, plots as embedded SVG images).
  - `src/i18n.ts`: all UI text in English and Romanian, placeholder
    filling, and the starting language.
  - `src/plotview.ts`: the plot under a line (drawing, cursor readout,
    exports), split out of `main.ts`.
  - `scripts/licenses.mjs`: writes `public/LICENSE.txt` and
    `public/THIRD_PARTY_LICENSES.txt` from the files in `node_modules`;
    `npm run build` runs it first.
  - `public/_headers`: Content Security Policy and other headers for
    Cloudflare Pages.
- **Plot drawing** (`src/plotsvg.ts`): plot data to an SVG string, with no
  DOM, so the same code draws the page, the SVG export and (via a canvas)
  the PNG export, and is unit-tested.
- **Tests** (`tests/`, 272 cases): Stage 1 physics, conversions, prefixes,
  display and dimension errors; plus built-in and user functions, constants
  (values, display, shadowing), vectors, ranges, indexing, tables, the solver
  (units inferred or from the guess, transcendental equations, no-solution
  and pole cases), and rendering (LaTeX for names, fractions, exponents,
  units, substitution steps, and KaTeX strict-mode rendering of a realistic
  notebook). Stage 3: tick generation (steps, ends, floating-point noise,
  labels), axis units (prefixes, prefix caps, powers of ten, °C, mixed kinds),
  CSV parsing (headers, units, separators, decimal commas, errors), the fit
  (checked against hand-worked values), plot lines (sampling, gaps, units,
  data, fits, errors) and the SVG output. Stage 4 (now 387 cases): the file
  format (round trip, validation, repairs, newer versions, damaged links,
  compressed and plain share links), every example notebook checked against
  hand-worked values in both languages, Markdown export, and the UI words
  (Romanian has every English key with the same placeholders).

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
- Matrices: `[1, 2; 3, 4]` (a semicolon starts a row) or `[[1, 2], [3, 4]]`;
  `A[i, j]` is one entry, `A[i]` a row. `*` is the matrix product.
- Systems: `solve eq1, eq2 for x, y [near gx, gy]`: equations and starting
  values are separated by commas outside brackets.
- `expr to unit` converts: `5 km/h to m/s`, `τ to ms`, `100 °C to °F`.
- `#` starts a note line; after a calculation it starts a comment, which
  is shown under the result. `## Title` is a section heading and
  `### Title` a subsection; headings make the table of contents.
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
- `plot V_C(t), V_in for t = 0 to 2.5 s` plots formulas over a range (201
  points; a bare `0` start takes the end's unit). `plot y vs x` plots against
  a vector or table column. `plot a, b vs x` shares the x; `plot a vs x1, b
  vs x2` gives each its own; a `for` plot can include `y vs x` data series.
  A plain name or table column is drawn as **points**, any other formula as a
  **line**. `... with fit` adds a least-squares straight line to each points
  series (or to each line, if there are no points).
- `meas = csv` makes a data table from the CSV text attached to the line.
  Header row: names, with units as `I [mA]`, `I (mA)` or `I / mA` (cells may
  carry units instead: `4.7 kΩ`). Columns are used as `meas.I`. Comma,
  semicolon or tab separated (with `;` or tab a decimal comma is accepted).
  Up to 1000 rows and 50 columns.
- `slope(x, y)` and `intercept(x, y)` give the least-squares line's values
  with units (e.g. a resistance from V against I).
- `u` may be typed for µ and `ohm` for Ω.
- Built-in functions: sqrt, abs, sin, cos, tan, asin, acos, atan, atan2,
  sinh, cosh, tanh, exp, ln, log (base 10), log10, log2, min, max, sum, mean,
  length, dot, cross, norm, round, floor, ceil, slope, intercept. Inverse trig returns an angle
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

### Complex numbers and phasors (Stage 5)

- **j, not i**, is the imaginary unit, as in electrical engineering, so
  that `i` stays free for currents. `j` is a constant like `e` or `g`: a
  variable called `j` replaces it, but a number with j straight after it
  (`2j`) is always imaginary.
- **Values**: a complex number is a math.js `Complex`; a complex quantity
  is a math.js `Unit` whose value is a `Complex` (math.js supports this:
  arithmetic, `to`, prefixes all work). `Scalar` is now
  `number | Complex | Unit`. `src/engine/complex.ts` holds the helpers.
- **Input**: `4j`, `4j Ω`, `2 + 3j`; a unit after brackets that hold only
  numbers and j, `(3 + 4j) Ω` (other brackets followed by a name keep
  meaning multiplication by a variable, so `(a + 1) m` with a variable `m`
  is unchanged); phasors `5∠30° V` or `5 V∠30°`. The angle **must** carry
  its unit (° or rad): a bare `5∠30` is refused with a hint, rather than
  guessing degrees. `polar(magnitude, angle)` does the same for values in
  variables (a plain-number angle there is radians, like `sin`).
- **Tidying**: a part smaller than 10⁻¹² of the magnitude is rounding noise
  and is set to 0 (cos 90°), and a complex result with no imaginary part
  left becomes real again: (1 + 2j)(1 − 2j) = 5, not 5 + 0j.
- **Display**: rectangular `(3 + 4j) Ω` or polar `5∠53.13° Ω`, chosen in
  Settings (saved in the notebook file and share links as
  `settings.complex`), or per line with `to polar` / `to rect`. The unit
  and prefix are chosen from the magnitude; each part gets the significant
  figures. Polar angles are in degrees, between −180° and 180°.
- **Functions**: `abs`, `arg` (alias `phase`, in degrees), `re`, `im`,
  `conj` (units kept), `polar`, `exp` of a complex number (Euler),
  `ZL(L, f)` = jωL and `ZC(C, f)` = 1/(jωC) with ω = 2πf. Because math.js
  keeps the angle as a dimension, `rad/s` and `Hz` can be told apart, so a
  second argument in rad/s is used as ω directly. `series(...)` adds,
  `parallel(...)` returns 1/Σ(1/Zᵢ) (a 0 Ω short wins; works for plain
  resistors too, and takes a vector).
- **Real-only places** refuse complex values with one message that names
  abs/arg/re/im: ordering (min, max, ranges), sin/cos/ln and other real
  functions, plots, fits, the solver. `sqrt` of a negative real number
  stays an error (usually a mistake in a formula) but says how to get the
  imaginary root: `j*sqrt(4)`.
- **TeX**: `4\mathrm{j}`, `\left(3 + 4\mathrm{j}\right)\,\mathrm{\Omega}`,
  `5\angle {30}^{\circ}` (braces so that ∠−45° keeps a sign, not a
  minus), `\overline{V}` for conj, `\operatorname{Re}`, `\arg`,
  `Z_1 \parallel Z_2` for parallel. `ZL`/`ZC` are typeset as operator
  names, not as Z_L, which would look like a variable.

### Matrices and linear systems (Stage 5)

- **Values**: a matrix is `Scalar[][]` (rows of equal length); `Value` is a
  scalar, a vector or a matrix. `isVector` is true only for a flat list.
  Entries may have units and be complex. `+ −` work entry by entry (or
  with one value), `*` is the matrix product (a vector on the right is a
  column, on the left a row), `/` only by a single value, `^n` for whole n.
- **Units in inverse, det, linsolve** (`src/engine/matrix.ts`): only
  matrices whose entry (i, j) has unit (row i) × (column j) are accepted;
  that is exactly what a system matrix of equations made of like terms
  looks like. Then inv(A)ⱼᵢ has unit 1/unit(Aᵢⱼ), det(A) the product of
  the diagonal units, and xⱼ in A·x = b the unit bᵢ / Aᵢⱼ. Anything else is
  refused with a message rather than given a meaningless unit.
- **Numerics**: Gaussian elimination with partial pivoting in complex
  numbers on an equilibrated copy (rows and columns scaled to a largest
  entry of 1), so kΩ next to µS is fine. A pivot below 10⁻¹² (after
  scaling) counts as singular; det then returns 0.
- **Systems by name** (`src/engine/system.ts`): the unknowns' units are
  inferred from the equations by walking each side and recording, for
  every + −, that both parts have the same unit; these conditions are
  linear in the unknown exponents and are solved per SI base unit. A
  plain `0` fits any unit (`... = 0`). If inference is not possible (the
  unknown inside a function it can't see through), the message asks for
  `near` values, which then set the units. The equations are then
  evaluated at s = 0 and at each unit vector to get A and b; one more
  point checks linearity (relative 10⁻⁷), so nonlinear systems are
  refused instead of answered wrongly. Uncertainty propagates per unknown
  (each is propagated before any is stored, so one unknown never stands
  in for another).
- **Display**: a matrix shows as `[1, 2; 3, 4]` with a shared unit when
  all entries have one kind, and as a bracketed matrix in TeX. A square
  or cube of a named unit is now written as such (5 mS², 6 V²), where it
  used to be SI base units.

### Offline and installable (Stage 5)

- `public/manifest.webmanifest` (name, standalone display, theme colour,
  icons 192/512, a maskable 512 and an SVG) and links in `index.html`.
  The icons are drawn by `scripts/icons.mjs` (an RC charging curve on
  axes, own design) and committed; rerun it only to change the design.
- The service worker is generated by the build: a small Vite plugin in
  `vite.config.ts` collects the files the build wrote plus `public/`,
  and `src/pwa.ts` turns that list into `sw.js`. The cache is named after
  a hash of the files, so every deploy gets a new cache and the old one
  is deleted on activation. Pages: network first, the stored page (`./`)
  when offline (so the URL fragment with a shared notebook still opens).
  Other files: cache first (their names carry content hashes). KaTeX's
  woff/ttf fonts are left out: current browsers use the woff2 ones
  (about 30 files are stored).
- `main.ts` registers it only in the built site over http(s); the first
  install shows "Ready to work offline". `_headers` sends `sw.js` with
  `Cache-Control: no-cache`, so a new deploy is picked up on the next
  visit; the page itself is fetched from the network first, so the new
  version shows as soon as one is online.
- Tests (`tests/pwa.test.ts`) run the generated worker against fakes of
  `caches` and `fetch` (install, activate cleanup, offline navigation,
  cache-first files, POST and other origins ignored) and check the
  manifest, icons, links and headers. Checked by hand on 2026-12-13 in a
  headless Edge (Chromium) driven over the DevTools protocol: the worker
  activated and stored 30 files, Chromium reported no installability or
  manifest errors, and with the network switched off a reload opened the
  app and calculated `(12 V)^2 / 4.7 kΩ to mW` = 30.64 mW with the KaTeX
  fonts. The in-app browser of the Claude desktop app cannot register
  service workers, so it is no place to test this.

### Notebook comfort (Stage 5)

- **Autocomplete** (`src/complete.ts`, pure; the list is drawn in
  main.ts): names defined above the line (from the last results), user
  and built-in functions (inserted with "(" and shown with their
  arguments for the formula functions), constants; units right after a
  number or a bracket, or after `to`, from the first letter; `\name` for
  symbols (∠ ± ° Ω µ and Greek letters). Names need two letters before the
  list opens. Nothing in the list is chosen until ↑/↓ move into it:
  Enter accepts only a suggestion chosen that way, otherwise it closes the
  list and makes a new line as always (so finishing a line with Enter
  never changes it). Tab accepts the chosen one, or the first. Esc
  closes. A name that is already complete is never rewritten: it is not
  offered again, and when it is a known name only longer names that start
  with it exactly are offered (`ms` does not offer `mS`, `sin` offers
  `sinh`). Accepting a function before an existing `(` does not add a
  second one. The key decision is `completionKeyAction` in
  `src/complete.ts`, tested on its own; the page wiring in main.ts was
  checked by hand. The input has
  `aria-autocomplete`, `aria-controls` and `aria-activedescendant`.
- **Undo/redo** (`src/history.ts`): snapshots of lines, steps flags and
  data before each change. Typing on one line is merged into one step
  while the pauses are shorter than 1.5 s; new, deleted, joined, moved,
  duplicated lines, accepted suggestions, inserted formulas, CSV imports
  and whole-notebook replacements are steps of their own. Ctrl+Z,
  Ctrl+Y and Ctrl+Shift+Z are taken over from the browser in the lines, so
  the native per-field undo never disagrees with the notebook. History is
  not saved: it starts empty when the page loads.
- **`i` for the imaginary unit**: `3 + 4i` with no `i` defined says to
  use j (the electronics convention) instead of "define i = 10". `i` is
  not taken as √−1, because in circuits it is usually a current; a user
  who defines `i` gets their variable, as before.
- **Did you mean**: an undefined name or function gets the closest known
  one when it differs only in capitals/underscores, or by one edit (two
  for names of 6+ letters); never for one- or two-letter names, where a
  guess would mostly be wrong (`src/engine/suggest.ts`).
- **Headings and contents**: `##`/`###` lines are kind `heading` with a
  level; a "Contents" box above the notebook lists them (hidden when there
  are none) and jumps to the line. Markdown export writes them as `##`/
  `###`, and comments as an italic line under the formula.
- **Print**: headings print as headings and are kept with the next line;
  before printing, an `@page` rule with margin boxes is written into
  `#page-style`: the title top left, author and date top right, "Page n /
  N" bottom right. Browsers without @page margin boxes (Firefox, Safari
  as far as known) print without them; the title block on the first page
  is still there.

### Formula library (Stage 5)

- `src/library.ts`: 19 entries in 8 categories (basics, RC/RL, AC and
  resonance, filters, op-amps, diodes and transistors, power, other), each
  a short notebook piece with a worked example. Notes are EN/RO, formulas
  identical. Every value shown is checked by hand in
  `tests/library.test.ts`, and every entry must run without an error in
  both languages.
- The "Formulas" button opens a dialog with a search box. The search folds
  case and diacritics, needs every word to match, looks in both
  languages, the summary, keywords and the formulas themselves (V_BE finds
  the transistor entry), and ranks title matches first. Enter inserts the
  first result.
- An entry is inserted after the line last edited (or at the end), after
  an empty line, and the toast offers Undo; in an empty notebook it
  replaces the empty line. Lines marked `steps` show their substitution.
- Names in entries are not made unique: inserting two entries that both
  define `R` redefines it, which the notebook allows (the later line wins
  below it). The test of each entry runs it on its own.

### Numerical tools (Stage 5)

- **Functions of a formula**: `integral(f, x, a, b)`, `derivative(f, x, x0)`,
  `maxof/minof/argmax/argmin(f, x, a, b)`, `sumof/prodof(f, k, first, last)`.
  They are "special forms" (`SPECIAL_FORMS` in evaluate.ts): their first
  argument is not evaluated up front but as a function of the variable
  named by the second. The variable is bound only inside f: `namesUsed`
  leaves it out (so `f(a) = integral(x^2, x, 0, a)` is accepted), and the
  TeX writer never substitutes a value for it. An older value with ± of
  the same name is ignored inside f. They are also in `FUNCTIONS` (as
  stubs) so the names are reserved and listed.
- **Units**: the variable runs over the unit of the bounds; the result has
  unit(f)·unit(x) for an integral and unit(f)/unit(x) for a derivative.
  The numbers are SI internally (`src/engine/numeric.ts`).
- **Methods**: adaptive Gauss–Kronrod 7/15 (split the worst interval,
  relative tolerance 10⁻¹⁰, at most 2000 intervals; ends never evaluated);
  Ridders' extrapolated central differences, after first shrinking the
  step by tens until the plain difference settles (a 0.1 s first step
  would be useless for a 1 ms time constant); a 400-point scan then
  golden-section search for extremes (a sharp peak narrower than 1/400 of
  the interval can be missed); sums term by term, up to 10⁶ terms.
- **Tables**: `interp(xs, ys, x)` is linear and refuses to extrapolate;
  `trapz(x, y)` is the trapezoid rule; `std` is the sample standard
  deviation (n − 1); `rsquared` reuses the line fit.
- **Display**: a named quantity per second is written as such (10 kV/s,
  2 kA/s), where it used to be SI base units.

### Uncertainty (Stage 5)

- **Input**: `4.70 ± 0.05 kΩ` (the unit belongs to both numbers),
  `(12.0 ± 0.1) V`, `4.7 kΩ ± 50 Ω`, `R_nom ± 1 %`, and `+/-` for keyboards
  without ±. "±" binds loosest: it takes everything to its left and right
  inside the same brackets (or between commas), so `V / (R ± 50 Ω)` needs
  the brackets. It is rewritten before parsing into a call `__pmK(a, b)`
  (K = a absolute, r percent, n bare number with the unit after the
  uncertainty), typeset back as `a \pm b`.
- **Meaning**: ± is a **standard uncertainty** (k = 1), and each ± is an
  independent source. A tolerance band is not: the example notebook says
  to divide a uniform ±a by √3.
- **Propagation** (`src/engine/uncertain.ts`): each uncertain value keeps
  one *part* per source, ∂f/∂xₖ·u(xₖ) in its own unit; u is the root sum of
  squares. Keeping parts (not only u) keeps correlations: R − R = 0 exactly,
  I²R with I = V/R equals V²/R. The parts come from central differences:
  the line is evaluated again with one source moved by ±10⁻⁴·u. So every
  function, unit, user function and even `solve` propagates without
  symbolic derivatives. A variable's value in `scope` is the best
  estimate, and `ctx.uncertain` holds its parts, so plots, tables and
  vectors simply use the best estimate.
- **Monte Carlo**: `... with monte carlo` at the end of a line evaluates it
  4000 times with every source drawn from a normal distribution
  (mulberry32 seeded by the source id, Box–Muller), so the same notebook
  always gives the same numbers. Shows the mean ± standard deviation and
  the 2.5 %–97.5 % points. Draws of an earlier first-order variable are
  rebuilt from its parts (linear); draws of an earlier Monte Carlo variable
  are reused, so correlations survive. If any draw fails (sqrt of a
  negative within the uncertainty) the line is refused with the count.
- **Rounding**: the uncertainty to 1 significant figure, or 2 when its
  first digit is 1 or 2, and the value to the same decimal place
  (`measuredParts` in format.ts); the first digit is read after rounding to
  9 significant figures, because the central differences leave about 10⁻¹¹
  relative noise (0.0299999999998 must count as 0.03). The line-fit
  results use the same rule now (they used to always show 2 figures).
- **Not propagated**: vectors and complex results show the best estimate
  with a note; the result of `table()` and plots use best estimates.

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

### Plots (Stage 3)

- **Our own SVG, no chart library.** A plot is a few hundred elements; the
  drawing code is about 350 lines, all of Stage 3 adds about 10 KB gzipped,
  and the SVG string doubles as the export. The engine (`plot.ts`) produces numbers and
  labels only; `plotsvg.ts` turns them into SVG.
- **Axis units**: one unit per axis, chosen like results are (the largest
  value picks the SI prefix: 0…2.5 ms reads 0, 0.5 … 2.5 with "[ms]"), always
  with prefixes whatever the notation setting. Units that take no prefix
  (m/s), capped prefixes (no ks) and big or small plain numbers get a common
  power of ten in the label instead: "[10⁶ m/s]", "[10³ s]". Labels use the
  quantity as typed (`V_C(t) [V]`), or the kind of quantity ("voltage [V]")
  when several curves share the axis.
- **Ticks**: steps of 1, 2 or 5 × 10ⁿ aiming at about 6 ticks (at most
  10). For `for` plots the x axis is exactly the range; otherwise axes
  extend to the next tick. Tick labels all use the same number of decimals.
- **One y axis only.** Curves of different kinds (a voltage and a current)
  give an error instead of a second axis; plot them on separate lines.
- **Gaps**: if a formula fails at some points (1/x at 0, sqrt of a negative)
  those points are left out and the line breaks there. If it fails at every
  point the error is shown.
- **Colours**: a fixed series order checked for colour-vision deficiency in
  light and dark; points also differ by marker shape (circle, square,
  triangle, diamond), and a legend appears whenever there are two or more
  series, so colour is never the only cue. Exports always use the light
  theme on white, since they usually go into reports. PNG is drawn at 2×.
- **Cursor**: shows the x value and each line's value there (straight-line
  interpolation between samples), and for data the nearest point. Values
  are shown in the axis units, so they match the tick labels.

### Data and fits (Stage 3)

- CSV text belongs to its `name = csv` line (saved alongside the lines), so
  the notebook stays a list of short text lines and the engine stays pure.
- A data table is not a value: it lives in its own map, and only
  `name.column` (a vector) can be used in formulas. Using the table itself
  says which columns it has.
- The fit is ordinary least squares with equal weights and no x
  uncertainty. Reported: slope and intercept with **standard uncertainties**
  (one standard deviation, from the scatter about the line, n − 2 degrees of
  freedom), R² and n. The uncertainty is rounded to 2 significant figures and
  the value to the same decimal place: "(4.676 ± 0.034) kΩ". With two points
  the line is exact and no uncertainty is given. The slope's unit is y/x, so
  V against I gives a resistance.
- **Calc's role in the family** (docs/ECOSYSTEM.md): Calc calculates. Its
  plots are for functions and small tables; fits with error bars or weights
  belong to the Lab data plotter, LTspice `.raw` files to Tefitzco Plot. A
  plot line asking for error bars, weights or a weighted fit
  (`... with error bars`) gives a short message pointing to Lab instead of
  being half-supported; a `.raw` file given to Import CSV, a data box or
  Open file gives a message pointing to Plot. The page has a "See also"
  block with the role, what Calc does not do and the chain of tools.
- **Shared CSV format** (docs/CSV-FORMAT.md): the one format Plot writes
  and Lab and Calc read. Calc skips `#` comment lines (Plot writes three
  above the header) and its error messages count rows as lines of the file.
  `tests/csvformat.test.ts` reads two real Plot exports
  (`tests/fixtures/`) and checks numbers worked out by hand; the same
  divider export, fitted in Lab, gives slope 0.6666644, and Calc's
  20·log10(max V_out / max V_in) = −3.522 dB matches 20·log10(2/3) =
  −3.5218 dB.

### Notebooks, files and links (Stage 4)

- **File format**: JSON, `{"format": "tefitzco-calc", "version": 1, title,
  author, date, settings, lines: [{text, steps?, csv?}]}`, saved as
  `<title>.tcalc.json`. Human-readable and diff-friendly; each line keeps
  its own Steps flag and CSV text. Opening a file checks the format and
  version (a newer version is refused with a message, not half-read),
  repairs what it can (bad settings fall back to defaults, CRLF and stray
  newlines in lines are cleaned) and accepts lines given as plain strings.
  At most 5000 lines.
- **Autosave**: the same JSON in `localStorage` after every change, inside
  try/catch; if the browser refuses (private mode, quota), one message says
  so and the page keeps working. Language and theme are saved separately,
  so opening a notebook does not change them. Notebooks saved by Stage 1–3
  are still read.
- **Share links**: the whole notebook goes in the URL fragment (`#nb=`),
  which browsers never send to the server, so sharing uploads nothing. It
  is deflate-compressed with the browser's `CompressionStream` and base64url
  encoded (`d.` prefix); `j.` is plain base64url JSON, kept so links can be
  made without compression. Opening a link replaces the notebook with an
  **Undo** button, and the fragment is then removed from the address bar so
  a reload does not open it again. Links over 2000 characters get a warning
  that some chat apps cut long links; the file is the safer way then.
- **Replacing a notebook** (New, Open, example, link) never asks first;
  it shows a 10-second Undo instead.

### Report, print and Markdown (Stage 4)

- **Print** uses the browser's print dialog (and its "Save as PDF") with a
  print stylesheet, rather than a PDF library: no extra code, real text in
  the PDF, and KaTeX prints sharply. The report shows the title, author and
  formatted date, notes as wrapping text, the typeset lines (not the typed
  input), tables, and plots redrawn in the light theme at a fixed width.
  Toolbar, buttons, line numbers, CSV boxes and the cursor readout are
  hidden; lines and plots are not split across pages. A small footer says
  it was made with Tefitzco Calc.
- **Markdown** uses `$$...$$` math, which GitHub, Obsidian, Typora and
  Pandoc render. Plots are embedded as SVG data URIs so the file stands
  alone.

### Language, theme, keyboard, accessibility (Stage 4)

- The UI language starts from the browser's language list (the first of
  English or Romanian found), can be switched, and is remembered. All UI
  text is in `i18n.ts`; the HTML marks translatable text with `data-i18n*`
  attributes. Examples open in the current language.
- Calculation errors are translated too: the engine's messages live in
  `src/engine/messages.ts` as two sets of functions (English, Romanian)
  with the same keys, and `evaluateNotebook(lines, settings, data, lang)`
  picks one for that run and switches back to English afterwards, so the
  engine stays pure and every other caller (and every older test) gets
  English. Romanian messages use the formal address of the rest of the
  Romanian UI ("Definiți-l…"), Romanian quotation marks („…”), indefinite
  articles for kinds of quantity ("o tensiune", "un curent") and Romanian
  counting ("20 de valori"). Typed keywords stay English in the messages
  (`solve ... for x near 1 V`), because that is what the person types.
- Theme: same as system (default), light or dark, through
  `html[data-theme]`; plots follow it on screen and are always light in
  exports and print.
- Shortcuts: Enter, Backspace, ↑/↓ (lines), Alt+↑/↓ (move line),
  Ctrl/⌘+D (duplicate), Ctrl/⌘+Shift+K (delete line), Ctrl/⌘+. (Steps),
  Ctrl/⌘+S (save file), Ctrl/⌘+O (open), Ctrl/⌘+P (print), Ctrl/⌘+/
  (list of shortcuts).
- Accessibility: skip link; every control labelled (checked: none without
  an accessible name); each line input is "Line n" and points at its error
  with `aria-describedby` plus `aria-invalid`; the error of the line being
  edited is announced once through one polite live region (not an alert on
  every keystroke); line numbers are hidden from screen readers; KaTeX
  outputs MathML for screen readers; visible focus outlines; muted text
  darkened to meet 4.5:1 contrast; `html lang` follows the UI language.

### Tooling and community (open-source foundations)

- **Linter: oxlint**, not ESLint. typescript-eslint (needed for ESLint to
  read TypeScript) supports TypeScript only below 6.1, and this project uses
  TypeScript 7. oxlint parses TypeScript itself, needs no TypeScript
  install and lints the whole repository in well under a second. Rules are
  in `.oxlintrc.json`: correctness errors, suspicious-code warnings, plus a
  few style rules; `npm run lint` allows no warnings. Rules that fight the
  code's style (sorting fresh arrays, functions inside functions, CSS
  side-effect imports) and Vitest rules that misread `expect(value,
  message)` are turned off, with test-only overrides.
- **CI** (`.github/workflows/ci.yml`): one job on Ubuntu with Node 22:
  `npm ci`, lint, tests, build, on every push and pull request; read-only
  permissions, no secrets, cancelled when a newer run starts.
- **Issue forms**: the "Calculation gives a wrong result" form requires the
  input, what the app showed, the expected value and the **source** of the
  expected value, so a report can become a test.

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
- Complex numbers: apparent and reactive power show in W (VA and var are
  the same dimension); `ZL(L, w)` with `w = 2*pi*f` computed in the
  notebook is read as a frequency in Hz (it has no rad in its unit), so it
  is 2π too large: pass `f`, or a value in rad/s. `dot()` does not
  conjugate. Trigonometric and logarithmic functions of complex numbers
  are not supported. `∠` is hard to type on most keyboards (copy it, or
  use `polar()`).
- Uncertainty: first order assumes the formula is close to linear over ±u
  (use Monte Carlo to check); inputs are independent (no way to enter a
  correlation between two readings); no uncertainty for vectors, complex
  values or data-table columns; a Monte Carlo line took roughly 50–100 ms
  in Node on the development machine, and it runs again on every
  recalculation.
- Comfort: autocomplete does not suggest data-table columns
  (`meas.V`) or keywords (`solve`, `for`, `plot`); the list is placed
  under the line and may cover the next lines; undo history is lost on
  reload; page headers depend on @page margin box support and were only
  checked by generating the rule, not on paper.
- Numerical tools: the derivative is numerical (about 8–10 correct
  digits, fewer for noisy or nested formulas); maxof/argmax can miss a
  peak narrower than 1/400 of the interval; integral and maxof re-evaluate
  the formula hundreds of times, so they are slow inside a plot sweep;
  no infinite limits for integrals; interp is linear only (no splines).
- Matrices: no eigenvalues, no rank or least squares for non-square
  systems, at most 8 rows/columns shown (bigger ones are cut with ⋮/…),
  no uncertainty for matrix results. Systems by name are linear only;
  a nonlinear system must be solved one equation at a time.
- `°C` arithmetic follows math.js: `20 °C + 5 °C = 25 °C` treats the second
  value as a difference. There is no separate "temperature difference" unit.
- `5 m/t`, with no spaces, reads `t` as tonne. Spaces around `/` mean the
  variable `t`. The help text says this.
- A unit after a constant is not read as a unit (`pi rad`); write `pi * 1 rad`.
- The bundle is about 285 KB gzipped (math.js in full, plus KaTeX).
- The solver finds one root, not all of them. When there are several, give
  a guess near the one you want. Roots that touch zero without crossing it
  are found only when the secant step reaches them (it does for (x − 2)² = 0).
- No matrices yet; vectors are one-dimensional.
- `rho` and `ρ` render the same but are different variables.
- Plots: linear axes only (no log axes, so no Bode plots yet), one y axis,
  at most 8 series, 201 samples per formula (sharp features between samples
  can be missed). Text width in the legend is estimated, not measured, so a
  very long label can overlap the next legend item.
- The fit is a straight line only, unweighted; per-point error bars are not
  read from the CSV.
- Data tables cannot be built from formulas, and a column cannot be added
  to a table; use vectors and `table(...)` for computed columns.
- A large CSV makes `localStorage` bigger (it is stored as text); browsers
  allow about 5 MB.
- The cursor readout is made for a mouse or the keyboard; it has not been
  tried on a touch screen.
- Substitution shows values with the display settings (4 significant figures
  by default), so the plugged-in numbers are rounded; the result is computed
  from the full-precision values.

### Known issues and open items (listed honestly)

- **Offline app**: tested only in Chromium (headless Edge), not on
  Firefox, Safari, iOS or Android, and the install prompt itself was not
  clicked through. The manifest's name and description are one text for
  both languages (a manifest cannot switch with the page's language). The
  first visit must be online; a notebook kept only in this browser's
  storage is lost if the browser clears site data.
- **Some engine output is still English in the Romanian UI**: plot axis
  labels that name a kind of quantity ("voltage [V]"), fit notes on plots,
  the typeset words "(solved numerically)" and "data table, n rows", and
  the plain-text summaries used for hover titles. Error messages are
  translated. Keywords (`to`, `solve`, `plot`, `for`, `near`, `vs`,
  `with fit`) are English by design.
- **The Romanian text** (UI, example notes, error messages) was written by
  me and has not been proofread by a native speaker yet.
- Romanian users must type a decimal point (`4.7`) in calculations; a
  decimal comma is only accepted in CSV data.
- Markdown export: GitHub does not show `data:` images, so plots are missing
  there (they show in Obsidian, Typora, VS Code and Pandoc). Math renders on
  GitHub.
- The print layout was checked in Chromium (print media emulation and the
  RC example). Firefox and Safari print engines were not tried; page
  breaks inside a long table are left to the browser.
- Very long share links (big notebooks, CSV data) may be cut by chat apps
  or exceed what some browsers accept in a URL; there is a warning above
  2000 characters but no hard limit.
- `CompressionStream` needs a 2023+ browser; older browsers can open plain
  (`j.`) links but cannot make compressed ones (sharing then fails with a
  message).
- The CSP in `public/_headers` was tested locally (a small server sending
  the same header: page, fonts, share links, SVG/PNG export, Markdown all
  work with no violations), not on Cloudflare itself.
- Ctrl+/ might be taken by the browser or an extension on some systems;
  the ⌨ button opens the same list. In the app's own preview pane the key
  never reached the page, so it was tested with a synthetic key event only.
- On macOS the shortcuts use ⌘ (detected from the platform string); not
  tried on a Mac.
- Touch screens: editing works, but the plot cursor and the line shortcuts
  have not been tried on a phone or tablet.
- Autosave is per browser and per device; clearing site data deletes it.
- The bundle is about 296 KB gzipped (Vite warns about the 1 MB chunk);
  see "What is next".
- There is no undo/redo across lines beyond the browser's own undo inside
  one input, and the Undo after replacing a notebook lasts 10 seconds.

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
- **Languages**: translate the remaining English engine output (axis
  labels, fit notes, "solved numerically"); let Romanian users type
  decimal commas.
- **More maths**: matrices, systems of equations, all roots of a
  polynomial.
- **Complex numbers, next**: a `||` operator for parallel; an easier way
  to type ∠ (autocomplete, Stage 5 step 6); complex roots from the solver;
  Bode plots (log axes, magnitude in dB and phase).
- **Plots**: log axes (Bode plots), a second plot type for bars or
  histograms, error bars from CSV columns, weighted and polynomial fits,
  zoom and pan, choosing the axis unit (`plot ... in ms`).
- **Display**: per-line "show in" unit preference, a temperature difference
  unit, choosing whether angles count as dimensionless.
