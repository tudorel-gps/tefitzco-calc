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
