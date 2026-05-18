---
status: investigation (no fix yet)
phase: 10
step: 3.2
date: 2026-05-12
---

# Partial-load investigation — "bazen grafikler eksik yükleniyor"

The per-widget reload button (`07654ef`) shipped as the **workaround** for
this. Step 3.2 is the **root cause** half.

## Lifecycle paths reviewed

- [src/hooks/useQueryResult.ts](../../src/hooks/useQueryResult.ts) — the
  Comlink-backed query subscription each widget runs.
- [src/engine/worker-client.ts](../../src/engine/worker-client.ts) —
  worker spawn + generation/respawn signal.
- [src/workers/query.worker.ts](../../src/workers/query.worker.ts)
  `executeQueryInner` + `lruInvalidate` + `ensureDuckDb`.
- [src/widgets/WidgetContainer.tsx](../../src/widgets/WidgetContainer.tsx)
  — loading overlay + error boundary.

## What's already correct

- **Stale-result discard.** Every settled promise checks
  `latestHash.current === dispatchKey` before touching state. A spec
  change between dispatch and settle drops the old result on the floor.
- **Worker-generation revalidation.** A worker crash bumps a counter
  via `subscribeToWorkerGeneration`; widgets re-run their queries even
  if the cached `data` still hash-matches. `dataGeneration.current` is
  compared to the live generation.
- **Debounce + cleanup.** 150 ms `setTimeout`; cleanup `clearTimeout`s
  the pending fire on dep change.
- **Cached-result short-circuit.** Returns before `setIsLoading(true)`
  fires, so a re-render with the same `data` is free.
- **Cache invalidation on overrides / cleanup.** `applyColumnOverrides`,
  `_terminateWorkerForCleanup`, and `useCompareConfigStore.clear()` all
  invalidate both the normal-mode and `compare:`-prefixed keys.
- **Worker init.** `executeQuery` awaits `ensureDuckDb()` — RPC calls
  on a freshly-spawned worker queue rather than drop on the floor.

## Theoretical stuck-spinner windows (low probability)

1. **A genuinely hung DuckDB query.** Comlink RPC never resolves; the
   widget's `isLoading` stays `true` until the worker is killed. Reload
   button doesn't help — the worker invalidate + re-fire round trip
   itself stalls on the same worker. We have no per-query timeout.
2. **Worker poisoned.** After 3 crashes inside 10 s
   `getQueryWorker()` throws. `useQueryResult` doesn't catch this
   synchronous throw because it happens inside `setTimeout` — the
   throw propagates out of the timer's callback, unhandled. The
   browser logs it; the widget's `isLoading` stays `true` forever.
3. **StrictMode double-invoke of functional setters.** `setReloadKey`
   uses a functional updater. In dev StrictMode a single `reload()`
   click bumps the key by 2 instead of 1. Cosmetic only — no UX impact
   in production, where StrictMode doesn't double-invoke.
4. **Concurrent identical queries.** Two widgets that share the exact
   same spec each dispatch independently — `executeQueryInner` has no
   in-flight dedupe. Both write to the LRU; the second overwrites the
   first. Inefficient, not buggy.

## What I cannot diagnose from code alone

The user complaint is qualitative — "sometimes". Without a repro
(screenshot of the stuck widget, console logs, the dataset that
triggered it, the sequence of actions before the spinner stuck), I
can't tell which of the four windows above (or a fifth I haven't
spotted) is the actual cause.

## Recommended next steps

1. **Capture a repro.** Open the dev panel (`?dev=1`) when the issue
   reproduces; screenshot the FPS / cache / heap counters and the
   browser console. Note the exact action sequence.
2. **Add a stuck-loading detector** (deferred until a repro lands).
   If `isLoading === true` for more than e.g. 10 s, log a warning with
   the spec hash and the in-flight worker generation. This is
   five lines in `useQueryResult.ts` and would surface root-cause #1
   (genuinely hung query) without changing behaviour.
3. **Guard the poisoned-worker throw** (deferred until a repro lands).
   Wrap the `getQueryWorker()` call in the timer callback with a
   try/catch that calls `setError(...)` so the widget shows an error
   state instead of an eternal spinner.

For now the reload-button workaround handles the typical case (stale
cache hit), which is the user's reported pain. Will revisit with a
repro.
