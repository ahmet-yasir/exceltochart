# Session State

**Updated:** 2026-05-20
**Current branch:** `phase/12-github-pages` (tip `b24750c`)
**Parent:** `master` @ `eee4bf3` (post phase-11-complete)

## Phase status

- **Phases 1 — 11:** ✅ all merged + tagged (latest tag:
  `phase-11-complete`).
- **Phase 12 — GitHub Pages deployment:** ✅ **shipped on
  `phase/12-github-pages`, awaiting `proceed` to merge + tag.** 7
  commits, see `docs/phases/12-report.md` for the full breakdown.

## Phase 12 — what landed (this session)

Made the app deployable to GitHub Pages with a two-branch flow
(source on `main`, built `dist/` on `gh-pages`). Custom domain
`exceltochart.ahmetyasirkulaksiz.com.tr` via `public/CNAME` so the
build serves from `/` rather than a project subpath.

Key pieces:

- **`README.md`** — bilingual (TR + EN), full feature list, privacy
  stance, tech stack, dev setup, deploy flow.
- **`LICENSE`** — MIT, copyright 2026 Ahmet Yasir Kulaksız.
- **`.github/workflows/deploy.yml`** — push to main → typecheck +
  tests → build → push `./dist` to `gh-pages` via
  `peaceiris/actions-gh-pages@v4`.
- **`public/coi-serviceworker.js`** — same-origin shim that adds the
  COOP/COEP headers GH Pages can't set, so DuckDB-WASM's `eh` bundle
  works (needs SharedArrayBuffer).
- **`public/CNAME`** — custom domain tag.
- **`vite.config.ts`** — `defineConfig` switched to function form,
  `base` defaults to `/` for the custom domain. `VITE_BASE` env var
  override available for project-subpath fallback.
- **`eslint.config.js`** — scoped `process` global to config files
  only so Node globals don't leak into app source.
- **`index.html`** — registers `./coi-serviceworker.js` before the
  app bundle.

Commits, oldest → newest:

| Commit | Subject |
|---|---|
| `c5dbf4e` | docs: phase 12 plan |
| `cc35900` | feat(build): set base for GitHub Pages subpath |
| `1a242da` | feat(deploy): add coi-serviceworker shim |
| `7d4cf9c` | ci: add GitHub Actions workflow |
| `ea00d43` | docs: add bilingual README |
| `ff07662` | feat(deploy): switch to custom domain |
| `b24750c` | docs: add MIT LICENSE |

## Gate at tip (`b24750c`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **273 / 273**
- `eslint`: 0 errors
- `npm run build`: succeeds; `dist/` produced with `CNAME` +
  `coi-serviceworker.js` at the site root
- `dist/index.html` references `/assets/*` (root) — correct for the
  custom domain

## Pre-flight checklist before push (for the user)

`docs/phases/12-report.md` "Pre-flight checklist" has the full list.
Summary:

1. Create the GitHub repo.
2. `git remote add origin …` + `git push -u origin main`.
3. Repo Settings → Pages → Source: `gh-pages` branch (root).
4. Repo Settings → Pages → Custom domain:
   `exceltochart.ahmetyasirkulaksiz.com.tr`, enforce HTTPS.
5. DNS: add `exceltochart` CNAME → `<user>.github.io`.

The first push triggers the workflow, which creates the `gh-pages`
branch automatically.

## Next concrete action

**Awaiting `proceed`** to merge:

1. `git checkout master && git merge --no-ff phase/12-github-pages`
2. `git tag phase-12-complete`

After tagging, the user pushes `master` to `origin/main` for the
first deploy.
