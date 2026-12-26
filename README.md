# Tefitzco Calc

**A free, open-source engineering calculation notebook with units that runs entirely in your browser.**

[![CI](https://github.com/tudorel-gps/tefitzco-calc/actions/workflows/ci.yml/badge.svg)](https://github.com/tudorel-gps/tefitzco-calc/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Live: **https://calc.tefitzco.com**

<!-- Screenshots: add the files to docs/screenshots/ and remove this comment.
![A notebook with typeset results and a plot](docs/screenshots/notebook-light.png)
![The same notebook in dark mode, in Romanian](docs/screenshots/notebook-dark-ro.png)
![A printed report saved as PDF](docs/screenshots/report-pdf.png)
-->

Write `R1 = 4.7 kΩ`, then `I = 12 V / R1`, and get `2.553 mA`, typeset like a
worked example on paper. Add volts to amps and you get a clear error instead
of a number.

Source code: https://github.com/tudorel-gps/tefitzco-calc

## Why this exists

Engineering homework and lab reports are full of small calculations with
units, and the usual tools are either a pocket calculator that forgets the
units or a large commercial package. Tefitzco Calc is a small, free tool for
students that keeps track of units, shows the working, and lets you hand in a
clean report, without an account and without sending your work anywhere. It
is the first tool of the planned Tefitzco family (see
[docs/ECOSYSTEM.md](docs/ECOSYSTEM.md)).

## Role in the ecosystem

The Tefitzco tools form a chain. Each does one job and passes its data to the next as a CSV file in one shared format ([CSV-FORMAT.md](https://github.com/tudorel-gps/tefitzco-calc/blob/main/docs/CSV-FORMAT.md)):

```
filters → plot → lab → calc
```

- Filters: design a filter (a separate project, made by someone else).
- [Tefitzco Plot](https://plot.tefitzco.com): present LTspice simulation results as report-ready plots.
- [Lab data plotter](https://lab.tefitzco.com): analyse measurements: fits with uncertainties, plots, a millimetre graph-paper guide.
- **Tefitzco Calc**: calculate: formulas, units, complex numbers, uncertainties; plots only of functions and small tables. ← this tool

What Tefitzco Calc does **not** do: regressions with error bars or weights
on measurements (use Lab; a plot line `... with error bars` or `with
weighted fit` says so), LTspice `.raw` files (use Plot; importing one says
so). Its plots are for functions and small tables; its `with fit` is a plain
straight line. Data comes in as CSV (**Import CSV…**), in the shared format.

## Features

- **Calculations with units**: SI units and prefixes, common non-SI units
  (psi, hp, BTU, mi, °F...), conversions with `to`, and checks that refuse
  to add a voltage to a current.
- **Readable results**: every line is shown as typeset math, with the SI
  prefix chosen for you (`2.553 mA`, not `0.002553 A`). **Steps** shows the
  formula with the numbers plugged in.
- **Functions, vectors, tables**: `f(x) = ...`, `[1, 2.2, 4.7] kΩ`, ranges
  such as `0 s:0.5 s:3 s`, `table(t, V(t))`.
- **Complex numbers and phasors** for AC circuits: `Z = (3 + 4j) Ω`,
  `V = 5∠30° V`, `ZL(10 mH, 1 kHz)`, `parallel(Z1, Z2)`, magnitude and
  phase, results in rectangular or polar form.
- **Uncertainty**: `R = 4.70 ± 0.05 kΩ`, `V = (12.0 ± 0.1) V`, `R_nom ± 1 %`;
  carried through every formula (first order, correlations kept), or
  simulated with `with monte carlo`; results rounded to the right digits.
- **Solve**: `solve V_C(t) = 0.9 * V_s for t` finds the value numerically;
  `solve eq1, eq2 for I_1, I_2` solves a linear system (mesh or nodal
  equations, also with impedances).
- **Matrices**: `G = [3 mS, -1 mS; -1 mS, 2 mS]`, `G * V`, `inv(G)`,
  `det(G)`, `transpose(A)`, `linsolve(G, I)`, with units.
- **Comfortable editing**: suggestions for names, functions and units as
  you type, `\angle` for ∠ and `\pm` for ±, undo/redo for the whole
  notebook, `## Sections` with a table of contents, comments, and "did you
  mean" hints.
- **Works offline**: after the first visit the app is stored in the
  browser and can be installed like an app ("Install" in the browser
  menu); calculations never needed a server.
- **Formula library**: a searchable menu of electronics calculations
  (dividers, RC/RL, resonance, filters, op-amps, LED, Zener, transistor
  bias, power, decibels...), each with a worked example, inserted into
  your notebook.
- **Numerical tools**: `integral(I(t), t, 0 s, 5 ms)`,
  `derivative(V_C(t), t, 0 s)`, `argmax(P(R), R, 1 Ω, 200 Ω)`,
  `sumof(...)`, `interp`, `trapz`, `std`, `median`, `rsquared`.
- **Plots**: `plot V_C(t) for t = 0 to 2.5 s`, data against data, straight
  line fits with uncertainties, and export to SVG or PNG.
- **Measured data**: paste or open a CSV file (`meas = csv`) and use its
  columns as `meas.I`.
- **Notebooks**: autosaved in this browser; save and open `.tcalc.json`
  files; share a link that contains the whole notebook (nothing is
  uploaded); print or save as PDF for a clean report; export to Markdown.
- **Example notebooks**: voltage divider, RC circuit, AC circuit with
  phasors, measurement uncertainty, mesh and nodal analysis, integrals,
  derivatives and extremes, resistor power rating,
  beam deflection, unit conversions, each checked against hand calculations.
- **English and Romanian** interface and error messages, light and dark
  themes, keyboard shortcuts, screen-reader labels.
- **Private by design**: no accounts, no cookies, no server. Visits are
  counted with cookie-free Cloudflare Web Analytics (see
  https://tefitzco.com/privacy/).

## Quick start

Use it online at https://calc.tefitzco.com, or run it
locally. You need [Node.js](https://nodejs.org/) 20 or newer.

```
git clone https://github.com/tudorel-gps/tefitzco-calc.git
cd tefitzco-calc
npm install        # install the dependencies (once)
npm run dev        # dev server with live reload, http://localhost:5173
npm test           # unit tests
npm run lint       # code checks (oxlint)
npm run build      # license files, type check, static site into dist/
npm run preview    # serve the built dist/ locally, http://localhost:4173
```

Then type one calculation per line:

```
# Ohm's law
V_in = 12 V
R_1 = 4.7 kΩ
I = V_in / R_1
P = V_in * I to mW
```

- A unit goes **straight after a number** (`10 mA`, `9.81 m/s^2`). Anywhere
  else a name is a variable, so `V = 12 V` and `m = 2 kg` work.
- `#` starts a note. `u` may be typed for µ and `ohm` for Ω.
- The **File** menu saves, opens, shares, prints and exports. **Ctrl+/**
  (⌘/ on a Mac) lists the keyboard shortcuts. The **Help** section under the
  notebook lists everything a line can do.

## Project structure

```
src/
  engine/        the calculation engine: pure TypeScript, no DOM
    notebook.ts    evaluates a notebook line by line
    evaluate.ts    expressions, unit checks, built-in functions
    messages.ts    every error message, in English and Romanian
    plot.ts        plot lines to numbers (no drawing)
    ...            units, formatting, LaTeX, solver, CSV, fit
  main.ts        the page: rows, menus, files, sharing, printing
  i18n.ts        interface text in English and Romanian
  doc.ts         the notebook file format and share links
  examples.ts    the example notebooks
  plotsvg.ts     plots drawn as SVG (also used for export)
  plotview.ts    a plot under a line, with cursor and export buttons
  markdown.ts    Markdown export
  site.ts        REPO_URL, the source-code link in the footer
tests/           Vitest tests (hand-checked values for the maths)
scripts/         licenses.mjs writes the third-party license notices
public/          _headers (security headers), generated license files
docs/            ECOSYSTEM.md and screenshots
.github/         CI workflow, issue and pull request templates
NOTES.md         design decisions, status and known issues
AGENTS.md        rules for AI coding agents working on this repository
```

## Roadmap

Planned, not promised; details under "What is next" in [NOTES.md](NOTES.md):

- smaller download (a slimmer math.js build, fonts on demand);
- errors that point at the exact part of a line;
- user-defined units (`unit kip = 1000 lbf`);
- matrices, complex numbers (AC circuits), systems of equations;
- log axes (Bode plots), error bars, weighted and polynomial fits;
- the remaining English engine output translated to Romanian.

## Known limitations

- It is a calculator, not a computer algebra system: the solver is
  numerical and finds one root; there is no symbolic simplification.
- No matrices or complex numbers yet, linear plot axes only, straight-line
  fits only.
- Keywords (`to`, `solve`, `plot`, `for`, `near`, `vs`, `with fit`) are
  English in both languages. Some plot labels and summaries are still
  English in the Romanian interface.
- Use a decimal point (`4.7`) in calculations; CSV files with `;` separators
  may use decimal commas.
- Results are shown to a set number of significant figures (4 by default);
  check them before relying on them for anything that matters.
- Notebooks autosaved in the browser are lost if browser data is cleared;
  save a file for anything you want to keep.

Not tested yet: printing in **Firefox and Safari**, the shortcuts on a
**Mac**, **phones and tablets**, and the Content Security Policy in
`public/_headers` **on Cloudflare** (it was tested locally). The full list is
under "Known issues" in [NOTES.md](NOTES.md).

## Deploying on Cloudflare Pages

It is a static site, so any static host works. On Cloudflare Pages:

1. In the Cloudflare dashboard: **Workers & Pages → Create → Pages →
   Connect to Git**, and pick the repository.
2. Build settings: framework preset **None** (or Vite), build command
   `npm run build`, build output directory `dist`, environment variable
   `NODE_VERSION` = `22`.
3. Save and deploy. Every push to `main` deploys again; other branches get
   preview URLs.
4. Custom domain **calc.tefitzco.com**: in the Pages project, **Custom
   domains → Set up a custom domain**, enter `calc.tefitzco.com`, and
   confirm. If `tefitzco.com` uses Cloudflare DNS the record is added for
   you; otherwise add a `CNAME` record `calc` → `<project>.pages.dev`.

`public/_headers` sets security headers (including a Content Security
Policy) that Cloudflare Pages applies; other hosts ignore the file.

### The GitHub link

The footer's "Source code on GitHub" link comes from one constant,
`REPO_URL` in `src/site.ts`. **It must match the real repository name**: if
the repository is renamed, moved to another account or organization, or you
deploy a fork, change it there and in the copy in `index.html` (a test checks
that the two and this README agree).

## Contributing

Bug reports, translations and pull requests are welcome. Please read
[CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).
A calculation that gives a wrong result is the most valuable bug report:
use the "Calculation gives a wrong result" issue template. Security issues:
see [SECURITY.md](SECURITY.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License, credits and third-party notices

Tefitzco Calc is released under the [MIT License](LICENSE).

It is built on:

- [math.js](https://mathjs.org/) (Apache-2.0): expression parsing and the
  units database;
- [KaTeX](https://katex.org/) (MIT; its fonts are under the SIL Open Font
  License 1.1): typeset math;
- [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/),
  [Vitest](https://vitest.dev/) and [oxlint](https://oxc.rs/) for
  development.

The full license texts of everything included in the website are in
`public/THIRD_PARTY_LICENSES.txt` (regenerated by `npm run build` and
linked from the site's footer).

Made by Tefitzco · contact@tefitzco.com

---

## Pe scurt, în română

**Tefitzco Calc** este un caiet de calcule inginerești cu unități de
măsură, gratuit și open source, care rulează în întregime în browser.
Scrieți `R1 = 4.7 kΩ`, apoi `I = 12 V / R1`, și obțineți `2.553 mA`, scris ca
într-un calcul pe hârtie. Interfața și mesajele de eroare sunt în română și
în engleză; cuvintele cheie (`to`, `solve`, `plot`, `for`) rămân în engleză.

- Numere complexe și fazori pentru circuite de curent alternativ:
  `Z = (3 + 4j) Ω`, `V = 5∠30° V`, `ZL(10 mH, 1 kHz)`, `parallel(Z1, Z2)`.
- Incertitudini: `R = 4.70 ± 0.05 kΩ`, `R_nom ± 1 %`, propagate prin orice
  formulă sau simulate cu `with monte carlo`.
- Sisteme de ecuații liniare (`solve eq1, eq2 for I_1, I_2`) și matrice
  cu unități: `inv`, `det`, `transpose`, `linsolve`.
- Editare comodă: sugestii de nume, funcții și unități, `\angle` pentru ∠,
  anulare/refacere, secțiuni `##` cu cuprins, comentarii.
- Funcționează fără internet după prima vizită și se poate instala ca
  aplicație (opțiunea „Instalare” din meniul browserului).
- Biblioteca de formule (butonul „Formule”): calcule de electronică gata
  făcute, cu exemple rezolvate, care se caută și se inserează în caiet.
- Instrumente numerice: `integral`, `derivative`, `maxof`/`argmax`,
  `sumof`, `interp`, `trapz`, `std`, `median`.
- Fără cont și fără cookie-uri (vizitele sunt numărate cu Cloudflare Web
  Analytics, fără cookie-uri): caietele rămân în browserul
  dumneavoastră și în fișierele pe care le salvați.
- Pornire locală: `npm install`, apoi `npm run dev`.
- Contribuții (inclusiv corecturi la traducere): vedeți
  [CONTRIBUTING.md](CONTRIBUTING.md).
- Licență MIT.
