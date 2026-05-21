# Phase 12 — GitHub Pages Deployment Report

**Branch:** `phase/12-github-pages` (off `master` @ `eee4bf3`)
**Status:** ✅ Shipped on branch, awaiting `proceed` to merge + tag
**Commits:** 7 (`c5dbf4e` → `b24750c`)
**Date:** 2026-05-20

## Summary

Made the app deployable to GitHub Pages with a two-branch publishing
flow: source on `main`, built `dist/` on `gh-pages`. Custom domain
`exceltochart.ahmetyasirkulaksiz.com.tr` configured via `public/CNAME`,
so the build serves from root (`/`) rather than a project subpath.
DuckDB-WASM's `eh` bundle works via a same-origin
`coi-serviceworker.js` shim that re-issues fetches with COOP/COEP
headers. GitHub Actions automates the build/deploy on every push to
`main`.

## Commits

| Commit | Subject |
|---|---|
| `c5dbf4e` | docs: phase 12 plan |
| `cc35900` | feat(build): set base='/exceltochart/' for GitHub Pages subpath |
| `1a242da` | feat(deploy): add coi-serviceworker shim for cross-origin isolation |
| `7d4cf9c` | ci: add GitHub Actions workflow that builds and pushes to gh-pages |
| `ea00d43` | docs: add bilingual README |
| `ff07662` | feat(deploy): switch to custom domain |
| `b24750c` | docs: add MIT LICENSE |

## Files added

- `README.md` — bilingual (TR + EN) project README with features,
  privacy stance, tech stack, dev setup, deploy flow, license.
- `LICENSE` — MIT, copyright 2026 Ahmet Yasir Kulaksız.
- `.github/workflows/deploy.yml` — CI workflow:
  - triggers on push to `main`/`master` + manual `workflow_dispatch`
  - typecheck + tests as a deploy gate
  - `npm run build`
  - `peaceiris/actions-gh-pages@v4` pushes `./dist` to `gh-pages`
  - concurrency group `pages` cancels superseded runs
- `public/coi-serviceworker.js` — same-origin service worker adapted
  from gzuidhof/coi-serviceworker (MIT). Adds COOP/COEP headers so
  DuckDB-WASM's `eh` bundle can use SharedArrayBuffer on GH Pages.
- `public/CNAME` — custom domain tag (`exceltochart.ahmetyasirkulaksiz.com.tr`).

## Files modified

- `vite.config.ts` — switch `defineConfig` to the function form,
  branch `base` on `command`: `/` for dev/preview/build (custom
  domain root). `VITE_BASE` env var keeps the door open for a
  project-subpath redeploy.
- `eslint.config.js` — scoped `process` global to `vite.config.ts` /
  `*.config.{ts,js}` so Node globals don't leak into app source.
- `index.html` — register `./coi-serviceworker.js` before the app
  bundle.

## Deploy flow

```
push to main
   │
   ▼
GitHub Actions (.github/workflows/deploy.yml)
   │  npm ci → typecheck → tests → build
   ▼
peaceiris/actions-gh-pages
   │  push ./dist → gh-pages branch
   ▼
GitHub Pages (Settings → Source: gh-pages)
   │  serves dist/
   ▼
exceltochart.ahmetyasirkulaksiz.com.tr
   ▲
   │  DNS CNAME → <user>.github.io
   │  GH Pages CNAME file → claims domain
```

## Gate at tip (`b24750c`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **273 / 273**
- `eslint`: 0 errors
- `npm run build`: succeeds, `dist/` produced (~38 MB incl. DuckDB
  WASM, gzip transfer ~700 KB JS + 35 MB wasm)
- `dist/CNAME`: contains the custom domain
- `dist/coi-serviceworker.js`: emitted at site root
- `dist/index.html`: references `./coi-serviceworker.js` + `/assets/*`

## Pre-flight checklist for the user

Before `git push origin main` produces a live site:

1. Create the GitHub repo (name doesn't have to be `exceltochart` —
   custom domain decouples the URL from repo name; but `exceltochart`
   matches the README).
2. Add remote: `git remote add origin git@github.com:<user>/<repo>.git`.
3. `git push -u origin main` — the workflow runs automatically.
4. On the first successful run, GitHub creates the `gh-pages` branch.
5. Repo Settings → Pages → Source: **Deploy from a branch → gh-pages /
   (root)**.
6. Repo Settings → Pages → Custom domain: `exceltochart.ahmetyasirkulaksiz.com.tr`.
   Tick **Enforce HTTPS** once the SSL provisioning finishes.
7. DNS at ahmetyasirkulaksiz.com.tr: add a `CNAME` record
   `exceltochart` → `<user>.github.io`. (Or `A` records pointing at
   the four GH Pages IPs if the apex were used — not the case here.)

## Open questions / known follow-ups

None at phase close. The deploy pipeline is fully automated; once the
DNS + Pages settings land, every push to `main` ships a new build.

Future enhancements (not in scope):
- Preview deployments per PR (would require either GH Pages env per
  branch or moving to a static host like Cloudflare Pages / Vercel).
- Sourcemap upload to an error tracker — currently sourcemaps ship to
  the public site, so production stack traces are decodable; user
  hasn't asked for telemetry so no further action.

## Next concrete action

**Awaiting `proceed`** to merge:

1. `git checkout master && git merge --no-ff phase/12-github-pages`
2. `git tag phase-12-complete`

After tagging, the user pushes `master` to `origin/main`. The
workflow takes over from there.
