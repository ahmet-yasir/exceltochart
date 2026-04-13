# Phase 1 — Foundation & Data Pipeline

**Branch:** `phase/01-foundation`
**Goal:** End-to-end vertical slice from file upload to a rendered (non-virtualized) preview of parsed data, with all heavy work off the main thread.

---

## Scope (exactly what Phase 1 delivers)

1. Vite + React 18 + TypeScript **strict** scaffold (strict + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes`).
2. Tailwind CSS with CSS custom properties in `src/themes/tokens.css` (`--color-bg`, `--color-fg`, `--color-accent`, `--color-border` at minimum).
3. Worker infrastructure using **Comlink** (never raw `postMessage`).
4. **DuckDB-WASM** loaded inside the query worker with bundled assets (no CDN).
5. File upload UI (`.csv` + `.xlsx`) that hands a `File` to the worker. Parsing happens **in-worker** with PapaParse (CSV) and SheetJS (XLSX).
6. Parsed rows are inserted into a DuckDB table.
7. A hardcoded query (`SELECT * LIMIT 100`, plus `SELECT COUNT(*)`) returns row count + preview rows.
8. Preview rendered in a plain HTML table (no virtualization — that is Phase 3).

## Out of scope (explicitly)

- Virtualization, query caching, query specs, widgets, filters, themes beyond tokens, i18n, layout, persistence, export. All land in later phases.

## Architecture for Phase 1

```
File → <UploadButton> → engine/worker-client (Comlink proxy)
                          │
                          ▼
                 workers/query.worker.ts
                          │
             ┌────────────┴────────────┐
             │                         │
     PapaParse (csv)            SheetJS (xlsx)
             └────────────┬────────────┘
                          ▼
                    DuckDB-WASM
                          │
                          ▼
            { rowCount, columns, preview }
                          │
                          ▼
                 <BasicTable> (React)
```

React only ever sees the preview slice (≤ 100 rows) + metadata. The raw row array never crosses the worker boundary.

## Folder layout touched

```
src/
├── app/
│   ├── main.tsx
│   └── App.tsx
├── components/
│   └── BasicTable.tsx
├── features/upload/
│   └── UploadButton.tsx
├── engine/
│   └── worker-client.ts
├── workers/
│   └── query.worker.ts
├── store/
│   └── dataset-store.ts
├── themes/
│   └── tokens.css
├── lib/
│   └── assert.ts
└── types/
    └── dataset.ts
tests/unit/
└── smoke.test.ts
```

## Packages (pinned)

**Runtime:** react@18.3.1, react-dom@18.3.1, zustand@5.0.2, comlink@4.4.2, @duckdb/duckdb-wasm@1.29.0, xlsx@0.18.5, papaparse@5.4.1

**Dev:** vite@6.0.3, @vitejs/plugin-react@4.3.4, typescript@5.6.3, @types/react@18.3.12, @types/react-dom@18.3.1, @types/papaparse@5.3.15, tailwindcss@3.4.17, postcss@8.4.49, autoprefixer@10.4.20, vitest@2.1.8, @vitest/ui@2.1.8, eslint@9.17.0, @typescript-eslint/parser@8.18.2, @typescript-eslint/eslint-plugin@8.18.2, eslint-plugin-react-hooks@5.1.0, eslint-plugin-react-refresh@0.4.16, prettier@3.4.2

## Implementation order

1. Scaffold Vite/React/TS strict. `tsc --noEmit` green on empty project.
2. Tailwind + tokens.css wired into `main.tsx`.
3. Worker RPC: `query.worker.ts` exposes `{ ping() }`, `worker-client.ts` wraps it in a Comlink proxy. Vitest smoke: ping returns pong.
4. DuckDB-WASM boot inside worker. Expose `init()`, `getTables()`.
5. `loadCsv(file)` — PapaParse in worker → DuckDB table via Arrow IPC or plain `INSERT`. Prefer `registerFileHandle` + `insertCSVFromPath` (DuckDB-WASM native, fastest path).
6. `loadXlsx(file)` — SheetJS in worker → CSV string → same DuckDB path as CSV, OR direct JSON rows via `insertJSONFromPath`.
7. `getPreview(table, limit)` — returns `{ rowCount, columns, rows }`.
8. `UploadButton` + `BasicTable` wired through a minimal Zustand store (`datasetId`, `preview`, `status`).
9. `tsc --noEmit`, `vitest run --reporter=dot`, `eslint`.
10. Manual demo: 100k-row CSV loads, main thread stays responsive (CSS spinner never stutters), Network tab empty.

## Risks & decisions to log in DECISIONS.md

- **XLSX ingestion path.** SheetJS → JSON rows → DuckDB `insertJSONFromPath` is simplest. If memory pressure shows up on 100k, switch to streamed CSV conversion. Decide after measurement.
- **DuckDB worker bundling.** Use the `duckdb-wasm` eh (exception-handling) bundle via Vite `?url` imports to avoid any runtime network calls. Verify `importScripts` path is rewritten by Vite.
- **Single worker for now.** Phase 1 uses one worker for both parsing and DuckDB. Parser-worker split (brief §4) is deferred to Phase 2 if there's contention — not speculating now.

## Success criteria (phase gate)

- [ ] 100k-row CSV uploads and shows row count + first 100 rows.
- [ ] DevTools → Network tab: **empty** during upload and query.
- [ ] Main thread performance trace: no task > 50ms during parse.
- [ ] `tsc --noEmit`: 0 errors.
- [ ] `vitest run`: all pass.
- [ ] `eslint .`: 0 errors.
- [ ] `docs/phases/01-report.md` written.
- [ ] `docs/SESSION_STATE.md` updated.
- [ ] All commits follow Conventional Commits.
