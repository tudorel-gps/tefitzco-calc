# The Tefitzco CSV format

The Tefitzco tools pass data to each other as CSV files in **one** format,
described here. A file written by one tool opens in the others without
editing:

```
filters → plot → lab → calc
```

| Tool | Writes | Reads |
|---|---|---|
| Filter Studio (not deployed yet) | yes: "Export CSV", the response of the designed filter (`frequency [Hz],gain dB [],phase [deg]`, the standard components in comments) | no |
| Tefitzco Plot (plot.tefitzco.com) | yes: "CSV of the data in view" | no (it reads LTspice files) |
| Lab data plotter (lab.tefitzco.com) | no | yes: "Open CSV file", with a choice of columns |
| Tefitzco Calc (calc.tefitzco.com) | no | yes: "Import CSV…", the file becomes a data table (`meas = csv`) whose columns are vectors with units (`meas.V_out`) |

## The rules

1. **Encoding**: UTF-8. Writers do not add a byte-order mark; readers skip
   one if it is there.
2. **Lines**: one record per line. Writers end lines with LF (`\n`);
   readers also accept CRLF.
3. **Comments**: a line whose first non-blank character is `#` is a
   comment and is ignored, wherever it is. Writers put comments only above
   the header, for example where the data came from.
4. **Separator**: a comma `,`.
5. **Numbers**: a decimal point, no thousands separators, optional exponent:
   `0.0015`, `-1.5e-3`, `4.7e3`. No units inside the cells: the unit is in
   the header. Every cell holds a number; there are no empty cells.
6. **Header**: exactly one header row, the first line that is not a
   comment. Each cell is `name [unit]`:
   - the unit is always in square brackets, also when there is none: `[]`;
   - units are written as symbols with an SI prefix where useful: `s`,
     `ms`, `V`, `mV`, `A`, `Hz`, `kHz`, `ohm`, `F`, `H`, `W`, `deg`;
     write `ohm` and `u` (micro) rather than `Ω` and `µ` so every reader
     and every keyboard copes (readers accept `Ω` and `µ` too);
   - decibels are not a unit: a level in dB is written with `dB` in the
     name and an empty unit, `V(out) dB []`; phase in degrees is
     `V(out) phase [deg]`;
   - names may contain spaces and brackets, as LTspice names do:
     `V(out) [V]`, `I(R1) [A]`.
7. **Quotes**: a cell that contains a comma or a double quote is written in
   double quotes, with inner quotes doubled (RFC 4180):
   `"V(a,b) [V]"`.
8. **Columns**: the first column is the independent variable (time,
   frequency, the swept source) unless the file says otherwise in a
   comment. A file from a `.step` simulation starts with the step
   parameter(s) (for example `r []`), so the runs can be told apart; the
   readers let you choose which columns to use. Plot says which column it
   used as x in a comment, `# range: NAME FROM to TO UNIT`; Lab picks that
   column as x when it opens the file.
9. **Same width**: every row has as many cells as the header.

## Example

The first lines of a real export from Tefitzco Plot (the sample
`divider_dc.raw`, X-Y view, x = V(in) from 0 to 0.5 V), as written, with
nothing changed:

```
# Tefitzco Plot export (plot.tefitzco.com)
# source: divider_dc.raw (DC transfer characteristic)
# range: V(in) 0 to 0.5 V
V1 [V],V(in) [V],V(out) [V]
0,0,0
0.01,0.01,0.006666667
0.02,0.02,0.01333333
0.03,0.03,0.02
```

The whole file is `tests/fixtures/plot-divider_dc.csv` in this repository;
`tests/csvformat.test.ts` reads it as Calc does (`d = csv`), and the Lab
data plotter's `src/lib/csvTable.test.ts` reads the same file and fits it.

## End-to-end tests

`tests/chain.test.ts` (here) and `src/lib/chain.test.ts` (Lab) read
byte-for-byte copies of files written by the other tools, and each writer
pins its own output with a test, so a change on either side fails a test:

| Fixture | Written and pinned by | Read by |
|---|---|---|
| `plot-divider47_dc.csv` | Plot, `tests/chain.test.ts`, from `samples/divider47_dc.raw` | Lab (linear fit = 2.2/6.9), Calc |
| `plot-filters_sk_butter_ac.csv` | Plot, from `samples/filters_sk_butter_ac.raw` | Lab, Calc |
| `filters-sk_butter.csv` | Filter Studio, `tests/chain.test.ts` | Lab (compared with the LTspice run, < 0.05 dB), Calc |

When a writer changes its export on purpose, update its fixture and the
copies in Lab and Calc in the same change.

## What each reader also accepts

Readers are lenient; writers are strict. Beyond the rules above:

- **Calc** accepts `;` or tab as the separator, and with those a decimal
  comma (`1,5`); a header unit in round brackets `I (mA)` or after a slash
  `I / mA`; a unit in a cell (`4.7 kΩ`). It reads at most 1000 rows and
  50 columns and says so if a file is larger. A header unit must be one
  that math.js knows, so `V(out)` with no brackets is read as the unit
  "out" and refused: write `V(out) [V]` or `V(out) []`.
- **Lab** accepts `;`, tab or spaces as the separator and a decimal comma
  with `;` or tab; round brackets for the unit; files without a header
  (the columns are then called x, y, …). It uses up to four columns at a
  time: x, y and optionally ±x and ±y, chosen from the file's columns.

## Limits worth knowing

- Plot writes every simulated point in view; a long transient run can have
  tens of thousands. Zoom in, or hide runs, before exporting for Calc
  (1000 rows); Plot warns when a file is larger than that.
- Single-precision LTspice values are written with 7 significant digits,
  the time or frequency axis with 15: more digits would only be noise.

## Changing the format

Change this document first, then the writers and readers in the same
release, with a test in each tool that reads a file written by the other.
The format has no version number; if it ever needs an incompatible change,
the first comment line will carry `# tefitzco-csv 2`.
