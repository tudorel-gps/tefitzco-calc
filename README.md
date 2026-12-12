# Tefitzco Calc

A free, open-source engineering calculation notebook with units, running
entirely in the browser. Write `R1 = 4.7 kΩ`, then `I = 12 V / R1`, and get
`2.553 mA` typeset like a worked example on paper. Add volts to amps and you
get a clear error instead of a number.

Source code: https://github.com/tudorel-gps/tefitzco-calc

Made for students. No accounts, no server, no tracking: your notebooks stay
in your browser and in the files you save.

## What it does

- **Calculations with units**: SI units and prefixes, common non-SI units
  (psi, hp, BTU, mi, °F...), conversions with `to`, and checks that refuse
  to add a voltage to a current.
- **Readable results**: every line is shown as typeset math, with the SI
  prefix chosen for you (`2.553 mA`, not `0.002553 A`). **Steps** shows the
  formula with the numbers plugged in.
- **Functions, vectors, tables**: `f(x) = ...`, `[1, 2.2, 4.7] kΩ`, ranges
  such as `0 s:0.5 s:3 s`, `table(t, V(t))`.
- **Solve**: `solve V_C(t) = 0.9 * V_s for t` finds the value numerically.
- **Plots**: `plot V_C(t) for t = 0 to 2.5 s`, data against data, straight
  line fits with uncertainties, and export to SVG or PNG.
- **Measured data**: paste or open a CSV file (`meas = csv`), use its
  columns as `meas.I`.
- **Notebooks**: autosaved in this browser; save and open `.tcalc.json`
  files; share a link that contains the whole notebook (nothing is
  uploaded); print or save as PDF for a clean report; export to Markdown.
- **Example notebooks**: voltage divider, RC circuit, resistor power rating,
  beam deflection, unit conversions.
- English and Romanian, light and dark themes, keyboard shortcuts.

## How to use it

Open the site and type one calculation per line.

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
- **Enter** makes a new line; **Steps** on a line shows the substitution.
- The **File** menu saves, opens, shares, prints and exports. Press
  **Ctrl+/** (⌘/ on a Mac) or the ⌨ button for all keyboard shortcuts.
- The **Help** section under the notebook lists everything a line can do.

Use a decimal point (`4.7`), not a decimal comma, in calculations; CSV files
with `;` separators may use decimal commas.

## Limitations

- It is a calculator, not a computer algebra system: the solver is
  numerical and finds one root; there is no symbolic simplification.
- No matrices or complex numbers yet (so no AC phasors), linear plot axes
  only (no Bode plots), straight-line fits only.
- Keywords (`to`, `solve`, `plot`, `for`, `near`, `vs`, `with fit`) are
  English in both languages. Error messages follow the interface language;
  plot axis labels and short result summaries are still English.
- Results are shown to a set number of significant figures (4 by default);
  check them before relying on them for anything that matters.
- Notebooks autosaved in the browser can be lost if browser data is cleared;
  save a file for anything you want to keep.

Not tested yet:

- printing and "Save as PDF" in **Firefox and Safari** (checked in
  Chromium-based browsers only);
- the keyboard shortcuts on a **Mac** (they use ⌘ there);
- **phones and tablets** (touch editing, the plot cursor);
- the Content Security Policy in `public/_headers` **on Cloudflare** itself
  (it was tested locally with the same header).

The full list is in [NOTES.md](NOTES.md) (Known issues).

## Running it locally

Needs Node.js 20 or newer.

```
git clone https://github.com/tudorel-gps/tefitzco-calc.git
cd tefitzco-calc
npm install        # install the dependencies (once)
npm run dev        # dev server with live reload, http://localhost:5173
npm run build      # license files, type check, static site into dist/
npm run preview    # serve the built dist/ locally, http://localhost:4173
npm test           # unit tests
```

### The GitHub link

The footer's "Source code on GitHub" link comes from one constant,
`REPO_URL` in `src/site.ts`. **It must match the real repository name**:
if the repository is renamed, moved to another account, or you deploy a
fork, change it there (and the copy in `index.html`, used before the script
runs; a test checks that the two and this README agree).

The calculation engine (`src/engine/`) is plain TypeScript with no DOM code
and is covered by the tests in `tests/`. [NOTES.md](NOTES.md) explains how it
works and why.

## Deploying on Cloudflare Pages

It is a static site, so any static host works. On Cloudflare Pages:

1. Have the repository on GitHub (or GitLab):
   https://github.com/tudorel-gps/tefitzco-calc or your own copy.
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages →
   Connect to Git**, and pick the repository. If you deploy a fork, change
   `REPO_URL` (see above) so the footer links to your copy.
3. Build settings:
   - Framework preset: **None** (or Vite)
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variable: `NODE_VERSION` = `22` (any version from 20 up)
4. Save and deploy. Every push to the main branch deploys again; other
   branches get preview URLs.
5. Custom domain **calc.tefitzco.com**: in the Pages project, open
   **Custom domains → Set up a custom domain**, enter `calc.tefitzco.com`,
   and confirm. If `tefitzco.com` is managed by Cloudflare DNS the record
   is added for you; otherwise add a `CNAME` record `calc` →
   `<project>.pages.dev` at your DNS provider. HTTPS is set up
   automatically once the record is active.

To deploy from your computer instead: `npm run build`, then
`npx wrangler pages deploy dist` (it asks you to log in to Cloudflare).

`public/_headers` sets security headers (including a Content Security
Policy) that Cloudflare Pages applies; other hosts ignore the file.

## License

MIT, see [LICENSE](LICENSE). Third-party libraries (math.js, KaTeX and
their dependencies) are listed with their licenses in
`public/THIRD_PARTY_LICENSES.txt`, which `npm run build` regenerates and
the site links in its footer.

Made by Tefitzco · contact@tefitzco.com
