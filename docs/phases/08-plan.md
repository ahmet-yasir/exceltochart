---
name: Phase 8 — Polish & Hardening
status: planning
branch: phase/08-polish-hardening
base: master @ 9320495 (phase-07-complete)
---

# Phase 8 plan — Polish & Hardening

The brief's seven items, grouped into four shippable steps so the
branch can land incrementally and the gate stays small.

## Scope from the brief (§5 Phase 8)

1. Full keyboard navigation
2. ARIA labels on all interactive elements
3. i18next with en + tr
4. Error boundary per widget
5. IndexedDB quota monitoring + cleanup flow
6. Worker crash recovery (auto-restart + replay last query)
7. Dev panel: FPS, query duration, cache hit rate, memory estimate

**Success criteria (brief §5):** Lighthouse Performance > 90,
Accessibility > 95. Stress test 1M rows — acceptable degradation,
no crash.

## Recon — current state

| Item | State |
|---|---|
| Keyboard nav | Partial — `onKeyDown` only in `MapEditor.tsx`. No focus trap in modals. |
| ARIA labels | Already widespread (20+ files). Needs audit pass, not a from-scratch build. |
| i18n | **Not started.** No `i18next` install, no `src/i18n/`, all strings hardcoded TR. |
| ErrorBoundary | **Not started.** No usage. |
| Quota monitoring | **Not started.** No `navigator.storage` calls. |
| Worker crash recovery | **Not started.** `worker-client.ts:7` notes the deferral from Phase 2. |
| Dev panel | **Not started.** |

## Non-goals

- New features. Phase 8 is a polish phase.
- Translation of error messages from third-party libs (DuckDB SQL
  errors, file parser errors). Wrapped at the UI layer with a
  generic localized message; raw text logged to console.
- A real RTL pass. We only ship LTR locales (en + tr); the layout
  isn't being audited for `dir="rtl"`.

## Delivery order

### Step 1 — Resilience (worker crash recovery + error boundaries)

The two biggest correctness items. Land first because they catch
bugs surfaced by the rest of the phase.

**Worker crash recovery** — `src/engine/worker-client.ts` extended
to detect `error` / `messageerror` events on the underlying `Worker`,
terminate the dead instance, spawn a fresh one, and replay the
*last* query spec per active widget. The widget sees a brief loading
state, not an error. Cache is cold-started (it lives in the worker).
Last-spec map kept in-memory in the orchestrator, not Dexie — a
true crash usually means bad state, replaying from disk would loop.

**ErrorBoundary per widget** — new `src/components/WidgetErrorBoundary.tsx`
wrapping the body of `WidgetContainer`. Catches render-time errors
from chart / table widgets, shows "Bu widget yüklenemedi" + a retry
button that re-mounts the inner tree. Title bar / menu remain
interactive so the user can delete the broken widget.

### Step 2 — Storage hardening (quota monitoring + cleanup flow)

`navigator.storage.estimate()` polled on app load + after every
upload. A sidebar surface ("Depolama" panel) shows usage as a
percentage bar. At ≥80% we warn; at ≥95% the upload button is
disabled with a clear "alanı boşaltın" message. Cleanup flow
exposes per-dataset delete + a "tümünü temizle" with confirm modal.

This panel doubles as the IndexedDB / OPFS hygiene UI the brief
asks for in §6 ("IndexedDB quota overflow has a user-facing flow").

### Step 3 — A11y + keyboard navigation

A small file (`docs/a11y-audit.md`) listing every interactive
component with its current state and the change needed. Then:

- Focus trap utility (`src/lib/focus-trap.ts`) used by every modal
  (8 currently). Tab cycles within modal; Esc closes; focus returns
  to the trigger element on close.
- Tab-stop audit on the dashboard grid: widgets reachable via
  arrow keys after first Tab into the grid; `Enter` opens the
  widget settings modal; `Delete` prompts removal.
- ARIA gaps from the audit filled in.
- Skip-to-content link at the top of `App.tsx`.

Lighthouse a11y baseline measured before and after; target ≥ 95.

### Step 4 — i18n + dev panel

**i18n** — `i18next@^23` + `react-i18next@^14` (both in brief's
tech stack). Two locales: `tr` (current strings) and `en`. Single
namespace `common.json` per locale to start; split if it grows past
~500 keys. Language switcher in the sidebar (next to theme
switcher). Default to browser language with `tr` fallback.

The migration is mostly mechanical: a sed-style sweep replacing
hardcoded strings with `t('key')` calls, building the TR catalogue
from the existing strings. EN catalogue authored manually — ~300
strings expected. Not a translation deep-dive; the goal is "works
in en", not "professionally localized".

**Dev panel** — toggleable via `?dev=1` URL param (off by default in
prod, always on in dev). Surfaces:

- FPS counter (rAF-driven, smoothed over 1s)
- Query duration (last + p95 over 30 queries)
- Cache hit rate (already tracked in worker; new RPC `getMetrics`)
- Memory estimate (`performance.memory.usedJSHeapSize` when
  available; "—" otherwise — Firefox doesn't expose it)

Lives in `src/components/DevPanel.tsx`, top-right overlay. Not
wired into Lighthouse a11y (it's a dev tool).

## Decisions to flag before implementation

1. **Default locale.** Browser language with `tr` fallback if
   neither `tr` nor `en` is preferred. Confirm or override.

2. **Dev panel visibility.** `?dev=1` query-param gate in
   production, always on in dev. Alternative: keyboard shortcut
   (Ctrl+Shift+D). Proposing query-param — scriptable, works on
   tablets, no chord conflicts.

3. **Quota cleanup UX.** Per-dataset delete + "clear all" with
   confirm modal. Alternative: auto-purge oldest dataset at 95%.
   Proposing user-driven (D-022 precedent — no silent state changes).

4. **i18n scope.** Wrap *every* user-visible string, including
   error toast messages. Not wrapped: console.error, console.warn,
   raw SQL error text, profiler internal labels.

## File plan

```
src/components/
  WidgetErrorBoundary.tsx                   new
  DevPanel.tsx                              new
  StorageQuotaPanel.tsx                     new
  LanguageSwitcher.tsx                      new
src/engine/
  worker-client.ts                          +crash recovery + replay
  query-orchestrator.ts                     +last-spec map per subscriber
src/lib/
  focus-trap.ts                             new
  storage-estimate.ts                       new
src/i18n/
  index.ts                                  new (init, detect, fallback)
  locales/tr/common.json                    new
  locales/en/common.json                    new
src/widgets/WidgetContainer.tsx             wraps body in ErrorBoundary
src/app/App.tsx                             +i18n provider, +skip link, +DevPanel
src/components/Sidebar.tsx                  +LanguageSwitcher, +StorageQuotaPanel
src/workers/query.worker.ts                 +getMetrics RPC
tests/unit/
  worker-client.test.ts                     new (recovery + replay)
  focus-trap.test.ts                        new
  storage-estimate.test.ts                  new
  i18n.test.ts                              new (key resolution, fallback)
  widget-error-boundary.test.tsx            new
docs/a11y-audit.md                          new
docs/phases/08-plan.md                      this file
docs/phases/08-report.md                    written at end
```

## Tests

Targets per step:
- Step 1: recovery test (kill worker mid-query, assert restart +
  replay); ErrorBoundary catches throwing render and shows fallback.
- Step 2: `storage-estimate` thresholds (80% warn, 95% block);
  cleanup flow round-trip.
- Step 3: focus-trap (cycle / Esc); skip-to-content link works
  with keyboard only.
- Step 4: i18n key resolution + fallback; missing-key warning;
  language switch re-renders.

Tests target: 132 → ~165 at end of phase.

## New deps

- `i18next@^23` and `react-i18next@^14` — both **listed in brief
  §3** tech stack, so no new approval needed.

## Risks

- **Worker crash recovery loop.** If the same query spec keeps
  killing the worker, we infinite-restart. Mitigation: track
  consecutive crashes per spec; after 3 crashes inside 10s, mark
  the spec as poison and surface an error instead of replaying.
- **i18n surface size.** ~300 strings × 2 locales = ~600 entries.
  Manageable but tedious. If a string lands in code without a
  catalogue entry it's silently shown as the key — Vitest test
  enforces catalogue completeness against a code scan.
- **Lighthouse a11y < 95.** Some ECharts canvases have no inherent
  a11y. Mitigation: each chart wrapped in a `<figure>` with
  `aria-label` summarizing the spec ("X by Y, sum"); that's enough
  to pass the audit even though canvases stay opaque.

## Phase gate

Standard: tsc 0, vitest green, eslint 0, build ok. Manual:
- Lighthouse run — Performance ≥ 90, Accessibility ≥ 95.
- 1M-row stress: parse, build a chart with a high-cardinality
  group-by, filter, switch theme, export Excel. No crash; UI
  remains responsive (perceived).
- Kill the worker via DevTools "stop worker"; widgets recover and
  rerender in < 2s.
- Switch language; every visible string changes.
- Set Chrome quota override to 95% used; upload is disabled with
  the right message.

## Out of scope (deferred)

- Show SQL toggle (Phase 6 carryover) — slot in if time allows
  during Step 4; otherwise revisit post-Phase-8.
- Comparison Mode (D-020 — Phase 9).
