# The Tefitzco family of tools

Tefitzco is a family of small, free, open-source tools for engineers
and students. Each tool does one job well, runs entirely in the browser and
lives on its own subdomain of tefitzco.com.

Status as checked on 13 December 2026: **three tools are live (Calc, Plot
and Lab), Filter Studio is audited and ready but not deployed, Signal is being built**; the rest are ideas with a name and a purpose, not products.
"Ready to publish" means the code builds, its tests pass and it was checked
in a browser, but the site is not online yet.

## The chain

Four of the tools form a chain. Each does one job and hands its data to the
next as a CSV file in one shared format, described in
[CSV-FORMAT.md](CSV-FORMAT.md):

```
filters → plot → lab → calc
```

Filters designs a filter, Plot presents its simulation, Lab analyses the
measurements, Calc calculates with the results.

Each tool's page says its role in one sentence, what it does **not** do,
and links the others under "See also"; each README has a "Role in the
ecosystem" section. When you try in one tool what another does better, it
says so: Calc points to Lab for fits with error bars and to Plot for
LTspice `.raw` files; Lab points to Plot for `.raw` files.

## The tools

| Subdomain | Tool | Purpose | Status |
|---|---|---|---|
| filters.tefitzco.com (planned) | **Filter Studio** | Design RC, RL, RLC and Sallen-Key filters with E-series values, a Bode plot and a CSV export that Lab and Calc read. | Audited in December 2026 (tables, IEC 60063, LTspice), 65 tests; not deployed, repository `tefitzco-filters` not on GitHub yet. See [ROADMAP.md](ROADMAP.md) |
| plot.tefitzco.com | **Tefitzco Plot** | Present LTspice simulation results (.raw files) as report-ready plots: stacked plots, Bode, X-Y, `.step` runs, cursors, measurements, exports (SVG, PNG, SVG for PDF, CSV). | Live at plot.tefitzco.com: 147 tests, checked in a browser with real LTspice files; works offline after the first visit (PWA); open source ([repository](https://github.com/tudorel-gps/tefitzco-plot)) |
| lab.tefitzco.com | **Lab data plotter** | Analyse measurements: least-squares fits with uncertainties (weighted or not), clean plots, a printable millimetre graph-paper guide with the points in mm; opens CSV files from Plot. | Live at lab.tefitzco.com: 76 tests, checked in a browser; open source ([repository](https://github.com/tudorel-gps/lab-data-plotter)). English only, light theme only |
| calc.tefitzco.com | **Tefitzco Calc** | Calculate: an engineering notebook with units, complex numbers and uncertainties, typeset results, steps, plots of functions and small tables, reports; imports CSV as a data table. | Live at calc.tefitzco.com; open source ([repository](https://github.com/tudorel-gps/tefitzco-calc)) |
| math.tefitzco.com | Everyday maths | Small calculators and explanations for everyday maths (percentages, proportions, conversions). | Planned |
| sim.tefitzco.com | Circuit simulator | Simulate simple circuits in the browser for learning. | Planned |
| tools.tefitzco.com | Tool directory | One page that lists the tools and links to them. | Planned |

New tools start from the
[tool-template](https://github.com/tudorel-gps/tool-template) repository, so
they share the same setup, look, footer and community files.

## Shared principles

Every Tefitzco tool follows these rules:

- **Free and open source**: MIT license, source code public on GitHub, no
  paid tier.
- **No accounts**: nothing to sign up for.
- **No cookies, no advertising**: no external requests to CDNs, font
  services or APIs. Visits are counted only with cookie-free analytics:
  Cloudflare Web Analytics on every tefitzco.com site, and Tefitzco's own
  tefitzco-track on every tool except Calc.
- **Your data stays in your browser**: work is kept on the device
  (browser storage, files you save, links you share yourself), never sent to
  a server.
- **Static sites**: plain HTML, CSS and TypeScript, hosted on Cloudflare
  Pages with a strict Content Security Policy.
- **Correct before clever**: calculations are tested against values worked
  out by hand or taken from cited sources; limitations are written down.
- **English and Romanian**: every visible text in both languages, with room
  for more. (The Lab data plotter is English only for now.)
- **Accessible and printable**: keyboard use, screen-reader labels, light
  and dark themes (not yet in Lab), clean printouts.
- **Works offline**: after the first visit each site keeps its files in the
  browser (a service worker) and opens without a connection.
- **Same look and footer**: "Made by Tefitzco", contact@tefitzco.com, the
  GitHub link, the MIT license and the third-party licenses on every page.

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
