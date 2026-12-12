# Rules for AI coding agents

## The project

Tefitzco Calc is a free engineering calculation notebook with units, for
students and engineers: a static website (Vite + TypeScript), no backend,
MIT licensed, first tool of the Tefitzco family (`docs/ECOSYSTEM.md`).
**Read NOTES.md first**: it has the status, the design decisions (display
rules, solver, plots, file format) and the known issues.

Layout: `src/engine/` is the pure calculation engine (no DOM); `src/main.ts`
and the rest of `src/` are the page; `tests/` holds the Vitest tests.

## Rules

- **MIT**: everything added must be compatible with the MIT license. Do not
  copy code, text, UI or symbols from other products. A new runtime
  dependency needs a reason, and its license must end up in the notices
  (`npm run licenses`, extend `scripts/licenses.mjs` if needed).
- **Privacy**: no tracking, no analytics, no cookies, no accounts, no
  external requests (CDNs, web fonts, APIs). Notebooks stay in the browser
  (localStorage, files, the URL fragment). Keep `public/_headers` strict.
- **Maths**: every calculation, conversion and displayed value is tested
  against a reference value worked out by hand or taken from a cited source,
  with the working in a comment next to it (see `tests/examples.test.ts`).
  Never take an expected value from the code's own output. Test the unit and
  the displayed text, not only the number.
- **Languages**: every new or changed visible text has an English **and** a
  Romanian string: interface text in `src/i18n.ts`, calculation messages in
  `src/engine/messages.ts`, example notes in `src/examples.ts`. Romanian
  uses the formal address ("Definiți", not "Definește"). Typed keywords
  (`to`, `solve`, `plot`, `for`) stay English.
- **Checks**: `npm run lint`, `npm test` and `npm run build` must pass before
  every commit.
- **Git**: small commits with clear messages. **Never push, create
  repositories, open pull requests or change GitHub settings unless the
  person asks for it.** Never force-push or delete branches.
- **Notes**: always update NOTES.md (status, decisions, known issues) when
  behaviour changes, and add a line to CHANGELOG.md under "Unreleased".
- **The GitHub link** lives in `REPO_URL` (`src/site.ts`) and must match the
  real repository; a test keeps `index.html` and the README in step.
- **Honesty**: do not claim features, tests or results that do not exist,
  and list what was not tested (browsers, devices).
