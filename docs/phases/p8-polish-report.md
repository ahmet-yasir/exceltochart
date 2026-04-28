---
name: Polish — Phase 8 follow-ups
status: shipped on branch, awaiting merge
branch: polish/p8-followups
base: master @ a4f7d17 (phase-08-complete)
---

# Polish report — Phase 8 follow-ups

Two of the three items from the agreed scope shipped. The third
(full i18n string sweep) is pulled out of this branch by user
request — it will land in a dedicated future phase rather than
inside a polish branch.

## What landed

### 1. Vendor bundle code-splitting (`73f64e9`)

`vite.config.ts` now ships `manualChunks` that splits heavy vendors
out of the main bundle:

| chunk | bytes | gzip |
|---|---|---|
| index (app code) | **138 kB** | **38 kB** |
| vendor-echarts | 548 kB | 185 kB |
| vendor-react | 196 kB | 62 kB |
| vendor-dexie | 96 kB | 32 kB |
| vendor-rgl | 60 kB | 20 kB |
| vendor-tanstack | 51 kB | 14 kB |
| vendor-comlink | 4 kB | 2 kB |

Before: a single 1.1 MB / 357 kB-gzip index chunk that grew on every
deploy and invalidated all caches.

After: app code is small and changes daily; vendors are big but
stable, parallelise across HTTP/2, and stay cached across deploys.

Echarts (548 kB) still trips the >500 kB warning — it's a single
library, no further split available without internal-API hacks.

### 2. Show SQL toggle (`31536f2`)

Phase 6 carryover finally landed. `buildSql` was extracted from
`query.worker.ts` into `src/engine/build-sql.ts` so the main thread
can preview the same SQL that the worker would run — no RPC, no
duplication. The worker now imports from the shared module too.

`WidgetSettingsModal` gains a "SQL göster" disclosure section at
the bottom of the form. When opened it renders the current
`buildSpec → buildSql` output through a `formatSqlForDisplay`
pretty-printer (clauses on new lines, columns indented), plus a
"Kopyala" button that writes the formatted SQL to the clipboard.

The preview reflects the live state: current global filters and
value groupings are baked into the spec so the displayed SQL is
exactly what would execute on Save.

12 unit tests cover both functions (`tests/unit/build-sql.test.ts`).

## What was pulled from scope (per user, 2026-04-28)

- **Full i18n string sweep across the remaining modals.** ~150
  strings across ~12 files (WidgetSettings, QueryBuilder,
  ColumnSettings, ValueGroupings + Map/Bin editors,
  ManagePinnedFilters, ImportReview, FilterBar / chips, Save/Load,
  Export buttons). User asked to defer this to a dedicated future
  phase rather than smuggle it into a polish branch. Phase 8's i18n
  infrastructure is in place so this is a pure mechanical sweep
  whenever it's prioritised.

## Gate at tip

- `tsc --noEmit`: 0 errors
- `vitest run`: **183 / 183** passing (171 → 183, +12 from the
  new `build-sql.test.ts`)
- `eslint`: 0 errors
- `npm run build`: ok (echarts >500 kB warning is the only
  outstanding chunk-size flag, unchanged from prior phases)

## Next concrete action

**Awaiting `proceed`** to merge:

1. `git checkout master && git merge --no-ff polish/p8-followups`
2. No tag (this is a polish branch, not a phase).

After merge, the deferred items are:
- i18n completion (full sweep) — promised to be its own phase
- Lighthouse measurement + 1M-row stress test — operational tasks,
  not coding work
- Per-spec poison counter (D-029 tightening) — small, low-priority
- Phase 9 — Comparison Mode (D-020) — the brief's largest deferred
  feature

Do **not** merge before user types `proceed`.
