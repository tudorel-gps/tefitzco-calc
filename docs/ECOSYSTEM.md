# The Tefitzco family of tools

Tefitzco is a planned family of small, free, open-source tools for engineers
and students. Each tool does one job well, runs entirely in the browser and
lives on its own subdomain of tefitzco.com.

This document describes the plan. **Only Tefitzco Calc exists today**; the
other tools are ideas with a name and a purpose, not products. Their
descriptions will change as they are designed.

## The tools

| Subdomain | Tool | Purpose | Status |
|---|---|---|---|
| calc.tefitzco.com | **Tefitzco Calc** | Engineering calculation notebook with units: typeset results, steps, plots, data, reports. | Working, open source ([repository](https://github.com/tudorel-gps/tefitzco-calc)), live at calc.tefitzco.com |
| lab.tefitzco.com | Lab data plotter | Turn measured lab data into clean plots and fits for lab reports. | Planned |
| math.tefitzco.com | Everyday maths | Small calculators and explanations for everyday maths (percentages, proportions, conversions). | Planned |
| sim.tefitzco.com | Circuit simulator | Simulate simple circuits in the browser for learning. | Planned |
| plot.tefitzco.com | Tefitzco Plot | Show LTspice simulation results (.raw files) as report-ready plots; exchanges data with the other tools as CSV. | In development: opens LTspice .raw files and plots their signals in stacked plots, Bode (magnitude and phase) or X-Y, with .step runs (colours, run selection, legend), zoom, log/linear axes, two cursors, Bode −3 dB / margins and measurements (min, max, mean, RMS, frequency), report styling and exports (SVG, PNG, SVG for PDF, clipboard, CSV with `name [unit]` headers that Calc reads); repository `tefitzco-plot` not published |
| tools.tefitzco.com | Tool directory | One page that lists the tools and links to them. | Planned |

New tools start from the
[tool-template](https://github.com/tudorel-gps/tool-template) repository, so
they share the same setup, look, footer and community files.

## Shared principles

Every Tefitzco tool follows these rules:

- **Free and open source**: MIT license, source code public on GitHub, no
  paid tier.
- **No accounts**: nothing to sign up for.
- **No tracking**: no analytics, no cookies, no advertising, no external
  requests to CDNs, font services or APIs.
- **Your data stays in your browser**: work is kept on the device
  (browser storage, files you save, links you share yourself), never sent to
  a server.
- **Static sites**: plain HTML, CSS and TypeScript, hosted on Cloudflare
  Pages with a strict Content Security Policy.
- **Correct before clever**: calculations are tested against values worked
  out by hand or taken from cited sources; limitations are written down.
- **English and Romanian**: every visible text in both languages, with room
  for more.
- **Accessible and printable**: keyboard use, screen-reader labels, light
  and dark themes, clean printouts.
- **Same look and footer**: "Made by Tefitzco", contact@tefitzco.com, the
  GitHub link and the MIT license on every page.

## Contribution philosophy

- **Small and focused**: each tool stays small enough for one person to
  understand. A new feature has to earn its place; a new tool is better than
  an overloaded one.
- **Trust comes from checks**: the most valuable contribution is a
  reproducible report of a wrong result, with the expected value and its
  source. Every fix comes with a test.
- **Written decisions**: each repository has a NOTES.md with its status,
  design decisions and known issues, kept current with every change, and an
  AGENTS.md with the rules for AI coding agents.
- **Welcoming**: translations, documentation fixes and examples are as
  welcome as code. Every repository has the same CONTRIBUTING.md, Code of
  Conduct (Contributor Covenant) and SECURITY.md.
- **Honest**: no invented features, statistics or testimonials; what is
  planned is labelled as planned.

Contact: contact@tefitzco.com
