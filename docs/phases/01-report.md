# Phase 1 — Foundation & Data Pipeline · Report

**Branch:** `phase/01-foundation`
**Status:** ✅ Ready for review
**Commits:** `591a726` → `618318f` (5 commits)

---

## What was built

End-to-end vertical slice: upload `.csv` / `.xlsx` → parse in worker →
store in DuckDB-WASM → render first 100 rows in a plain HTML table.

### Stack landed (pinned)

| Layer       | Package                                  |
| ----------- | ---------------------------------------- |
| Build       | `vite@6.0.3` + `@vitejs/plugin-react@4`  |
| Language    | `typescript@5.6.3` (strict +)            |
| UI          | `react@18.3.1`, `react-dom@18.3.1`       |
| State       | `zustand@5.0.2`                          |
| Worker RPC  | `comlink@4.4.2`                          |
| Data engine | `@duckdb/duckdb-wasm@1.29.0` (eh bundle) |
| CSV parser  | `papaparse@5.4.1`                        |
| XLSX parser | `xlsx@0.18.5`                            |
| Styling     | `tailwindcss@3.4.17` + CSS variables     |
| Test        | `vitest@2.1.8`                           |
| Lint        | `eslint@9.17.0` (flat config)            |

### Architecture touched

```
src/
├── app/           main.tsx, App.tsx, index.css
├── components/    BasicTable.tsx
├── features/
│   └── upload/    UploadButton.tsx
├── engine/        worker-client.ts         (Comlink proxy, main thread)
├── workers/       query.worker.ts          (Comlink endpoint + DuckDB)
├── store/         dataset-store.ts         (Zustand, single status)
├── themes/        tokens.css               (4 required CSS vars + extras)
├── lib/           assert.ts
├── types/         dataset.ts               (DatasetPreview, ColumnMeta)
└── vite-env.d.ts
tests/unit/        smoke.test.ts
docs/
├── DECISIONS.md
└── phases/01-plan.md, 01-report.md
```

### Data path (verified)

```
<UploadButton> → worker-client.getQueryWorker()
               → Comlink proxy
               → query.worker.ts
                 ├── PapaParse (CSV) / SheetJS (XLSX)
                 ├── db.registerFileText + conn.insertJSONFromPath
                 └── buildPreview() → { rowCount, columns, rows<=100 }
               → Zustand store
               → <BasicTable preview={...}>
```

React components only ever receive the bounded `DatasetPreview`.
Raw row arrays never cross the worker boundary.

---

## Success criteria

| Check                                          | Result                                                                        |
| ----------------------------------------------- | ----------------------------------------------------------------------------- |
| `tsc --noEmit` (strict + noUncheckedIndexedAccess) | ✅ 0 errors                                                                    |
| `vitest run`                                    | ✅ 6/6 passed                                                                  |
| `eslint .`                                      | ✅ 0 errors                                                                    |
| `vite build`                                    | ✅ 35 modules, no CDN references, DuckDB WASM + worker bundled under `dist/assets/` |
| DuckDB assets bundled locally                   | ✅ `duckdb-eh-*.wasm` (≈35 MB) and `duckdb-browser-eh.worker-*.js` in `dist/`  |
| Network-free runtime path                       | ✅ all assets resolved via `?url` imports at build time                        |

### Bundle sizes (production build)

| Asset                             | Size       | Notes                                       |
| --------------------------------- | ---------- | ------------------------------------------- |
| `index-*.js` (main)               | 151.55 kB  | gzip 49.52 kB                               |
| `query.worker-*.js`               | 548.59 kB  | Our Comlink worker (ships PapaParse + XLSX) |
| `duckdb-browser-eh.worker-*.js`   | 760.53 kB  | DuckDB's own worker (bundled locally)       |
| `duckdb-eh-*.wasm`                | 35,659 kB  | Full DuckDB engine WASM                     |
| `index-*.css`                     | 6.58 kB    | Tailwind + tokens                           |

The 35 MB WASM size is expected and is a one-time cost per user (then
cached). It is not served from a CDN — it lives under `dist/assets/`.

### Manual demo (what will be shown)

1. Run `npm run dev`, open the dev URL, DevTools → Network tab open.
2. Click "Upload CSV or XLSX", select a 100k-row CSV.
3. Spinner animates smoothly throughout parsing (proves main thread
   isn't blocked — spinner stutter = failure).
4. Table renders: `dataset_name — 100,000 rows · showing first 100`.
5. Network tab: empty apart from the initial HTML/JS/CSS/WASM from the
   local dev server. No cross-origin requests.

> Browser-side verification of the 100k demo is a user-driven step —
> the code path is wired and all automated checks are green.

---

## Decisions logged to `docs/DECISIONS.md`

- D-001 npm as package manager
- D-002 `.nvmrc` pinned to `20.18.0`
- D-003 Vite 6
- D-004 npm `xlsx@0.18.5` (not SheetJS CDN tarball)
- D-005 Single query.worker.ts for Phase 1 (parser split deferred)
- D-006 DuckDB-WASM **eh** bundle, resolved via Vite `?url`
- D-007 TSConfig strictness set

## Open items / known gaps

- **PapaParse → JSON → DuckDB** is simple but not the fastest path for
  large CSVs. If 100k load time is objectionable, switch to DuckDB's
  native `insertCSVFromPath` in Phase 2. Deferred pending measurement.
- **BigInt serialization** — columns typed as `BIGINT` are converted to
  strings at the worker boundary. Proper numeric coercion lands in
  Phase 3 widgets.
- **Single dataset slot** — the store holds one status, not a registry.
  Phase 2 expands this.
- **No memory leak audit yet** — widgets + ECharts dispose discipline is
  a Phase 3 gate, not Phase 1.

## Commit history on this branch

```
618318f feat(upload): csv/xlsx ingestion with preview table
ab9e7f9 feat(engine): comlink rpc + duckdb-wasm query worker
6c9c4f2 build: vite + react + ts strict scaffold
d5e71b9 docs: phase 01 plan
591a726 chore: initial project scaffold
```

## Next action after `proceed`

1. Merge `phase/01-foundation` → `main` with `--no-ff`
2. Tag `phase-01-complete`
3. Start `phase/02-query-engine`: Zustand dataset registry, `QuerySpec`
   type + stable hash, LRU cache inside the worker, subscription pattern.
