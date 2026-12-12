# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project
uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Community files: contributing guide, code of conduct, security policy,
  issue and pull request templates, funding placeholders.
- Continuous integration (lint, tests, production build) on every push and
  pull request; oxlint.
- `AGENTS.md` (rules for AI coding agents) and `docs/ECOSYSTEM.md`.
- Complex numbers and phasors: `j`, `4j Ω`, `(3 + 4j) Ω`, `5∠30° V`,
  `polar()`, `abs`, `arg`/`phase`, `re`, `im`, `conj`, complex `exp`;
  impedances `ZL(L, f)` and `ZC(C, f)`; `series()` and `parallel()`;
  rectangular or polar display (setting, or `to polar` / `to rect` on a
  line); new example "AC circuit with phasors".
- Uncertainty: `4.70 ± 0.05 kΩ`, `(12.0 ± 0.1) V`, `R ± 1 %`, `+/-`;
  first-order propagation through every formula, user function and
  `solve`, with correlations kept; `with monte carlo` for a seeded
  simulation; results rounded by the usual rule; new example
  "Measurement uncertainty".
- Matrices: `[1, 2; 3, 4]`, product, `transpose`, `det`, `inv`, `A^-1`,
  `trace`, `identity`, `linsolve(A, b)`, `A[i, j]`; units and complex
  entries are handled (a conductance matrix inverts to resistances).
- Systems of linear equations by name: `solve eq1, eq2 for x, y`, with the
  units of the unknowns worked out from the equations; complex
  coefficients; uncertainty carried through. New example "Mesh and nodal
  analysis".
- Numerical tools: `integral`, `derivative`, `maxof`, `minof`, `argmax`,
  `argmin`, `sumof`, `prodof` over a named variable, with units; `interp`,
  `trapz`, `std`, `median`, `rsquared`, `prod`. New example "Integrals,
  derivatives and extremes".
- Notebook comfort: autocomplete of names, functions (with arguments),
  constants and units; `\angle`, `\pm`, `\ohm`, `\mu` and Greek letters
  for symbols; undo/redo for the whole notebook (Ctrl+Z / Ctrl+Y);
  "Did you mean ...?" in errors for misspelt names; `##`/`###` section
  headings with a table of contents; comments shown under results;
  printed pages with the title, author/date and page numbers in the
  margins (where the browser supports it).
- Formula library ("Formulas" button): 19 searchable electronics
  calculations (Ohm's law, dividers, RC/RL, reactance, resonance, RC
  filters, op-amp gain, LED and Zener resistors, transistor bias, power
  rating, battery life, decibels, wire resistance), each with a worked
  example, inserted into the current notebook with Undo.

### Changed

- Fit results (slope and intercept) are rounded with the same rule as
  other uncertainties: 1 significant figure in the uncertainty, 2 when it
  starts with 1 or 2.
- "(solved numerically)" is now translated.
- Squares and cubes of named units are shown as such (`6 V²`, `5 mS²`)
  rather than in SI base units.
- In `solve`, a plain `0` on one side fits a side with any unit.
- A quantity per second is shown as such (`10 kV/s`) rather than in SI
  base units.

## [0.1.0] - 2026-12-12

First public version.

### Added

- Calculation engine with units: SI and common non-SI units, prefixes,
  conversions with `to`, dimension checks with plain-language errors.
- Typeset results (KaTeX) with automatic SI prefixes and optional
  substitution steps.
- User functions, constants, vectors, ranges, tables, a numerical solver.
- Plots drawn as SVG with a cursor readout, CSV data import, straight-line
  fits with uncertainties, SVG and PNG export.
- Notebook files (`.tcalc.json`), autosave in the browser, share links that
  carry the notebook in the URL fragment, print/PDF report, Markdown export.
- Five example notebooks checked against hand calculations.
- English and Romanian interface and calculation messages, light and dark
  themes, keyboard shortcuts, accessibility labels.
- Footer with contact, source link and license; third-party license notices;
  security headers for Cloudflare Pages.

[Unreleased]: https://github.com/tudorel-gps/tefitzco-calc/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/tudorel-gps/tefitzco-calc/releases/tag/v0.1.0
