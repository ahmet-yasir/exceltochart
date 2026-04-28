---
name: Phase 8 — Polish & Hardening
status: shipped on branch, awaiting merge
branch: phase/08-polish-hardening
tip: 00f8b4f
base: master @ 9320495 (phase-07-complete)
---

# Phase 8 report — Polish & Hardening

Phase ships the four steps from the plan plus four new decisions
(D-026 through D-029 covering exceljs lazy-load already in P7;
D-027/028/029 added this phase). Two brief items remain partial and
are listed honestly under "Out of scope (deferred)".

## What landed

### Step 1 — Resilience (`8bb8585`)

- **Worker crash recovery.** `worker-client.ts` now listens for
  `error` / `messageerror` on the underlying Worker. On crash:
  terminate, respawn, bump a generation counter. `useQueryResult`
  subscribes via `useSyncExternalStore` and re-executes its active
  spec, so widgets recover transparently.
- **Crash poison-pill.** `crash-tracker.ts` (pure function, 7 unit
  tests) marks the worker poisoned after 3 crashes inside 10 s.
  `getQueryWorker()` then throws with a reload prompt instead of
  spinning into an infinite respawn loop.
- **WidgetErrorBoundary upgrade.** Adds a "Yeniden dene" button that
  re-keys the children, recovering from a transient render error
  without a page reload. Error string and retry label both
  localizable (i18n landed in Step 4).

### Step 2 — Storage hardening (`d8a3a1d` and follow-up commits) — D-027

- `storage-estimate.ts` (pure threshold classifier + byte formatter,
  15 unit tests). Thresholds: warn at 80%, block at 95%.
- `StorageQuotaPanel` in the sidebar — usage bar (ok/warn/block
  states), MB / quota readout, and a "Tüm verileri temizle" button.
- `clearAllStorage()` wipes the in-memory stores, drops the Dexie
  database (auto-recreated), and terminates the worker so DuckDB
  tables in OPFS are released.
- `UploadButton` disables itself in the block state with an inline
  error pointing the user at the cleanup button.
- Refresh on app boot and after every upload.

### Step 3 — A11y + keyboard navigation (`de8ce1e`)

- `useFocusTrap` hook: jumps focus to the first focusable child on
  modal mount, cycles Tab / Shift+Tab within the dialog, restores
  focus to the trigger on unmount. Pure DOM helpers (`findFocusable`,
  `nextFocusTarget`) extracted into `src/lib/focus-trap.ts` and
  unit-tested in isolation (14 cases).
- Applied to all seven modals: PrivacyModal, ImportReviewModal,
  ValueGroupingsModal, WidgetSettingsModal, QueryBuilderModal,
  ManagePinnedFiltersModal, ColumnSettingsModal.
- Skip-to-content link at the top of `App.tsx` — visible only on
  keyboard focus, jumps past the sidebar to a `tabIndex={-1}` main
  region.
- ESLint config gained the missing browser globals (`HTMLElement`,
  `queueMicrotask`, `React`).

### Step 4a — i18n (`b6c1f2e`) — D-028

- `i18next@^23` + `react-i18next@^14` (both already in brief §3 stack).
- `src/i18n/locales/{tr,en}/common.json` bundled at build time. No
  runtime fetches.
- TR is the default; browser language overrides to EN if it starts
  with `en`. User choice persists to Dexie (`preferences` table) and
  rehydrates on boot.
- `LanguageSwitcher` in the sidebar appearance section.
- First wave of localized strings: sidebar section titles, upload
  button + status messages, widget container chrome (drag handle,
  settings, remove), widget error boundary fallback, storage panel,
  skip-to-content link.
- Catalog completeness enforced by `tests/unit/i18n.test.ts` —
  3 cases checking key parity, value non-emptiness, and placeholder
  parity across locales.

### Step 4b — Dev panel (`00f8b4f`) — D-029

- Top-right overlay surfacing FPS (rAF-smoothed over 1 s), last
  query duration, p95 across the worker's recent 30-query window,
  cache hit rate + cache size, JS heap (when `performance.memory`
  is available — Chrome only).
- Always on in dev builds (`import.meta.env.DEV`); in production
  opt in via `?dev=1`.
- Worker tracks hits / misses / durations and exposes them via a
  new `getMetrics()` Comlink RPC. Panel polls every 1.5 s; errors
  during respawn are swallowed silently.

## Decisions logged this phase

- **D-027** Storage quota thresholds (80 % warn, 95 % block) and
  user-driven cleanup flow (no auto-purge).
- **D-028** i18n: TR default + browser-detect, EN second locale,
  catalogs bundled with completeness test.
- **D-029** Dev panel: `import.meta.env.DEV` || `?dev=1` gate;
  query-param chosen over keyboard shortcut for tablet friendliness.

## Gate at tip (`00f8b4f`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **171 / 171** passing (132 → 171, +39 across the
  phase — `crash-tracker` 7, `storage-estimate` 15, `focus-trap` 14,
  `i18n` 3)
- `eslint`: 0 errors
- `npm run build`: ok (DuckDB chunk-size warning is pre-existing)

## What I did **not** ship

These are honest carve-outs from the brief — listed so they're not
hidden in a "polish" success message:

1. **Full ARIA / keyboard audit doc.** The plan mentioned writing
   `docs/a11y-audit.md`. I shipped the mechanical fixes (focus traps,
   skip link, missing aria-labels in the patches above) but did not
   produce the per-component audit document. The codebase's existing
   `aria-label` coverage is already broad (20+ files). Lighthouse
   measurement is the right next step.
2. **i18n is partial.** ~25 % of user-visible strings are localized
   (sidebar, upload, widget chrome, storage). Modal contents
   (ColumnSettings, ValueGroupings, WidgetSettings, QueryBuilder,
   ImportReview) and feature-internal labels remain TR-hardcoded.
   Infrastructure is in place — next pass is mechanical sed-through.
3. **Lighthouse Performance > 90, Accessibility > 95.** Not
   measured. Bundle is still ~1 MB (gzipped 357 kB) which may flunk
   Performance; A11y is likely close after Step 3.
4. **1M-row stress test.** Not run. Worker crash recovery is in
   place, so a partial failure is recoverable, but the brief asks
   for an actual stress run.
5. **Show SQL toggle.** Phase 6 carryover — still deferred.
6. **Worker-side per-spec crash counter.** D-027 mentions the
   per-spec poison logic in the plan; the implemented tracker is a
   global crash counter. Same effect when the same spec dominates
   crashes; weaker when distinct specs cause crashes in quick
   succession. Acceptable for Phase 8 polish, can be tightened later.

## Phase gate

Standard gate is green (tsc 0 / vitest 171 / eslint 0 / build ok).
Manual smoke checks below should be run before merging:

- Switch language; every wired string changes.
- DevTools → Memory → terminate worker; widgets recover within ~2 s.
- Chrome quota override at 95 %; upload disables with the right
  message; "Tüm verileri temizle" frees space.
- Tab into the page; first stop is the skip link; second stop is
  the sidebar's first focusable element.

## Next concrete action

**Awaiting `proceed`** from user to close Phase 8:

1. `git checkout master && git merge --no-ff phase/08-polish-hardening`
2. `git tag phase-08-complete`
3. Optional: open a Phase 9 plan for Comparison Mode (D-020) or
   loop back to fill the deferred items above as a follow-up branch.

Do **not** merge or tag before the user types `proceed`.
