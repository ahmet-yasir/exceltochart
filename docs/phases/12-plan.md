# Phase 12 — GitHub Pages Deployment

**Branch:** `phase/12-github-pages` (off `master` @ `eee4bf3`)
**Phase opened:** 2026-05-20
**Goal:** Ship `exceltochart` as a static site on GitHub Pages with a
two-branch publishing flow (source on `main`, built output on
`gh-pages`).

## Decisions (from clarification round)

- **Repo name:** `exceltochart` (not yet created on GitHub).
- **Pages source:** `gh-pages` branch — classic two-branch setup
  (source on `main`, built `dist/` on `gh-pages`).
- **DuckDB-WASM compatibility:** ship `coi-serviceworker` polyfill so
  Cross-Origin-Isolated headers work on GH Pages (which can't set
  custom COOP/COEP).
- **README scope:** full — project pitch, privacy stance, dev setup,
  demo link, tech stack, license.

## Scope

### Files to add
1. `README.md` — full project README (TR + brief EN section)
2. `public/coi-serviceworker.js` — embedded COOP/COEP polyfill (~70 lines)
3. `.github/workflows/deploy.yml` — CI workflow:
   - trigger: push to `main`
   - steps: checkout → setup node → `npm ci` → `npm run build` → push
     `dist/` to `gh-pages` branch via `peaceiris/actions-gh-pages`
4. `LICENSE` — MIT (if user agrees; ask if not)

### Files to modify
1. `vite.config.ts` — add `base: '/exceltochart/'`
2. `index.html` — register `coi-serviceworker.js` before main bundle
3. `src/app/main.tsx` (if needed) — service worker registration
4. `.gitignore` — already good; might add `dist/` confirmation

### Files NOT touched
- All source under `src/` (UI is shipped as-is from Phase 11)
- Tests
- All other config files

## Constraints carried from project brief

- Zero runtime network calls (§14). The COI service worker intercepts
  same-origin fetches and adds COOP/COEP headers — no new external
  network calls.
- No custom webfonts. Already satisfied (system stack + bundled Roboto
  TTFs as committed assets).
- No telemetry / analytics on the README's demo page.

## Branch + tag plan

- Work on `phase/12-github-pages`.
- On `proceed`: `git checkout master → git merge --no-ff → git tag
  phase-12-complete`.
- User pushes `master` to `origin/main` manually (not by Claude — per
  CLAUDE.md "never push unless asked").
- GitHub Actions on first push builds and creates `gh-pages` branch
  automatically.

## Batch sequence

| Batch | Task |
|---|---|
| 12.1 | `vite.config.ts` — add base path |
| 12.2 | `public/coi-serviceworker.js` + `index.html` registration |
| 12.3 | Local build verification (`npm run build` + `npm run preview`) |
| 12.4 | GitHub Actions workflow `.github/workflows/deploy.yml` |
| 12.5 | `README.md` |
| 12.6 | `LICENSE` (MIT — ask before adding) |
| 12.7 | Phase report + session state |

## Gate criteria (each batch)

- `tsc --noEmit`: 0 errors
- `vitest run`: still 273/273
- `eslint`: 0 errors
- `npm run build`: succeeds, dist/ produced
- Manual preview check (`npm run preview`)

## Next action

Apply Batch 12.1 (vite base path).
