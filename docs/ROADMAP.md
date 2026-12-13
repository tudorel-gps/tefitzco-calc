# Tefitzco roadmap

The real state of every tool on **13 December 2026**, and the next tasks,
in order. Each task can be done by an agent with no other context than the
repositories: it names the repository, the files, what "done" means and
what needs the owner. Read the repository's `AGENTS.md` first; it holds
the family rules, the CSV format, how to publish and the known traps.

Repositories live on GitHub under `tudorel-gps`. On the author's machine
they are checked out side by side in `Documents/Default Project/`.

## State of the tools

| Tool | Repository | Site | State |
|---|---|---|---|
| Tefitzco Calc | `tefitzco-calc` (public) | https://calc.tefitzco.com | Live. 708 tests. Push to `main` deploys. |
| Lab Data Plotter | `lab-data-plotter` (public) | https://lab.tefitzco.com | Live. 76 tests. Push to `main` deploys. English only, light theme only. |
| Tefitzco Plot | `tefitzco-plot` (public) | https://plot.tefitzco.com | Live. 147 tests. Push to `main` deploys. |
| Filter Studio | `tefitzco-filters` (**local only**, no GitHub repository) | not deployed | Audited Dec 2026: 4 defects fixed, maths verified against tables and LTspice. 65 tests. Ready to publish. |
| Tefitzco Hub | `tefitzco-hub` (**local only**) | not deployed | Lists calc/lab/plot live, filters/signal soon. 10 tests. |
| Tefitzco Signal | `tefitzco-signal` | not deployed | In development in its own repository by another agent; not described here. |
| tool-template | `tool-template` (public) | none | The skeleton; `docs/NEW-TOOL.md` is the recipe. |
| tefitzco.com | `tefitzco-com` | https://tefitzco.com (live) | Not covered by this roadmap (not looked at). |

### Filter Studio audit (December 2026), for the record

Found and fixed, each with a test: the CSV export did not follow the
family format (`frequency_hz,...` header); the Sallen-Key low-pass listed
C1 = 4Q²·C2 as a "standard" value with 0 % error (it is rarely an E-series
value; now rounded up and R1 ≠ R2 solved exactly); the interface did not
say how R1, R2, C1, C2 are wired (in the high-pass R1 goes to ground);
"See also" missed Lab. Verified: every formula, the Butterworth, Bessel
and Chebyshev coefficients recomputed from the polynomials, E12/E24/E96
against IEC 60063, one filter of every kind in LTspice (difference
5·10⁻⁹ dB). Not verified: real op-amps, tolerances, built hardware,
Firefox/Safari/phones. Details: `tefitzco-filters/NOTES.md`.

Also fixed in the same pass: Calc's build failed in a folder whose path
contains spaces (`scripts/licenses.mjs`).

## Next tasks, in order

### 1. Publish Filter Studio

- **Needs the owner**: create the public GitHub repository
  `tudorel-gps/tefitzco-filters`; `npx wrangler login` or a Pages project
  connected to GitHub; the custom domain.
- **Before the first push**: the 6 first commits of `tefitzco-filters` (and the 3 first of `tefitzco-hub`)
  (up to `docs: document Filter Studio...`) carry the author's personal
  email, not the GitHub noreply address. Ask the owner whether to publish
  them as they are, or to rewrite the author email of those unpublished
  commits (`git rebase -r --root --exec "git commit --amend --no-edit
  --reset-author"` with the noreply address configured) **before** the
  first push. Never rewrite after pushing.
- Steps: `git remote add origin https://github.com/tudorel-gps/tefitzco-filters.git`,
  `git push -u origin main`; set `REPO_URL` in `src/site.ts` and the
  footer link to the repository (a test may need the new URL); deploy as
  in `AGENTS.md` → "Publishing"; domain `filters.tefitzco.com`.
- In a browser on the built site: no CSP errors, EN/RO, light/dark, a
  375 px window, the CSV download opens in https://lab.tefitzco.com.
- Then: hub `tools.json` → filters `live` with its URL; add Filter Studio
  to "See also" of Plot (`src/site.ts`, `index.html`, i18n) and Lab
  (`index.html`); GitHub description, website and topics (see
  `tool-template/docs/NEW-TOOL.md` step 7).
- Done: `curl -sI https://filters.tefitzco.com` → 200 with the CSP header;
  the hub test expects filters `live`.

### 2. Decide what the hub is

- **Needs the owner**: https://tefitzco.com is already live from
  `tefitzco-com`. Either merge the hub's content (`tools.json`, the flow
  SVG, `docs/ECOSYSTEM.md`) into `tefitzco-com`, or publish the hub
  elsewhere, or retire it. Ask; do not change `tefitzco-com` without that
  answer.
- If the hub stays: create its GitHub repository, set `REPO_URL`-style
  footer link, deploy as in `AGENTS.md`.
- Done: one home page, one copy of the tool list.

### 3. Fill in Tefitzco Signal in the hub

- When Signal has a README or is published: replace the placeholder
  `role` and `notDo` texts of `signal` in `tefitzco-hub/src/data/tools.json`
  (EN and RO), add its place in the flow if it reads or writes CSV, its
  `seeAlso`, and a row in `docs/ECOSYSTEM.md`.
- Done: hub tests pass; no placeholder text left.

### 4. Lab Data Plotter: join the family look

In `lab-data-plotter`:
1. English/Romanian interface: move every visible text of `index.html`
   and `src/main.ts` into a new `src/i18n.ts` (copy the pattern and the
   key-parity test from `tool-template`), language menu in the header,
   formal Romanian.
2. Dark theme: the template's `src/prefs.ts` and palette.
3. Footer like the others (relative `./LICENSE.txt` links, i18n keys).
4. Add `.gitattributes` (`* text=auto eol=lf`), CONTRIBUTING.md,
   CODE_OF_CONDUCT.md, SECURITY.md from `tool-template`.
5. **Needs the owner**: whether the LICENSE copyright line becomes
   "Tefitzco" (today "Lab Data Plotter contributors").
- Done: the 76 tests plus new i18n/prefs tests pass; checked in a browser
  in both languages and themes.

### 5. Cross-browser pass for the live tools

- For calc, lab, plot (and filters once live): Firefox and, if available,
  Safari/iOS and an Android phone: open a sample, export, switch language
  and theme, check the console for CSP errors.
- Done: each NOTES.md lists the browsers and versions tried.

### 6. Filter Studio, next features

- A real op-amp option (finite GBW) for Sallen-Key and its effect on the
  low-pass stopband; group-delay view; multiple-feedback (MFB) and
  gain ≠ 1 topologies; higher orders as cascades.
- Every new formula: references, a slope/fc test, and a new case in
  `verification/ltspice/` (run it, see its README).

### 7. Calc, next features

- See "What is next" in `tefitzco-calc/NOTES.md` (bundle size, error
  positions, user units, Bode plots).

## Keeping this file true

Update the table and remove finished tasks in the same commit that
finishes them. Dates are absolute (e.g. 13 December 2026).
