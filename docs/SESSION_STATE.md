# Session State

**Updated:** 2026-04-28
**Current branch:** `polish/p8-followups` (tip after this commit — polish report)
**Master tip:** `a4f7d17` (`phase-08-complete`)

## Phase status

- **Phase 1 — 8:** ✅ all merged. Tags `phase-01-complete` … `phase-08-complete`.
- **Polish: Phase 8 follow-ups:** ✅ **shipped on branch, awaiting merge**

## Polish branch — shipped

See `docs/phases/p8-polish-report.md` for the full write-up. Recap:

1. ✅ Vendor bundle code-splitting (`73f64e9`) — main chunk
   1.1 MB → 138 kB, vendors split into 6 named chunks.
2. ✅ Show SQL toggle in WidgetSettingsModal (`31536f2`) —
   Phase 6 carryover finally closed.
3. ⏭️ **Full i18n string sweep — pulled from scope at user's
   request.** Will be its own dedicated future phase rather than
   inside a polish branch.

## Gate at tip

- `tsc`: 0 errors
- `vitest`: **183 / 183** green (171 → 183 across this branch)
- `eslint`: 0 errors
- `build`: ok (echarts >500 kB warning is the only flag)

## Next concrete action

**Awaiting `proceed`** to merge:

1. `git checkout master && git merge --no-ff polish/p8-followups`
2. No tag (polish branch).

## Open future work

- **i18n completion phase** — ~150 strings across ~12 files;
  infrastructure already in place from Phase 8.
- **Phase 9 — Comparison Mode** (D-020) — the brief's largest
  deferred feature.
- **Operational verification** — Lighthouse measurement and 1M-row
  stress test (manual, not coding).
- **Per-spec poison counter** (D-029 tightening) — small, low priority.

## Files touched this session

- `vite.config.ts` — `manualChunks` splitter
- `src/engine/build-sql.ts` (new, extracted from worker)
- `src/workers/query.worker.ts` — imports the shared `buildSql`,
  drops the local copy + unused imports
- `src/features/query-builder/WidgetSettingsModal.tsx` — Show SQL
  disclosure block + clipboard button
- `tests/unit/build-sql.test.ts` (new, 12)
- `docs/phases/p8-polish-report.md` (new)
