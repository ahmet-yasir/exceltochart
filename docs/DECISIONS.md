# Decisions Log

> ADR-lite: one line per reversible decision. If it's load-bearing, expand
> with a short paragraph.

## 2026-04-10

- **D-001** Package manager: **npm** (matches brief §10.2 commands; lockfile is `package-lock.json`).
- **D-002** Node target: `.nvmrc` pinned to `20.18.0` (LTS). Local machine has Node 25.3.0 — Vite 6 supports both, `.nvmrc` is documentary.
- **D-003** Build tool: **Vite 6** with `@vitejs/plugin-react@4`.
- **D-004** `xlsx` distribution: npm `xlsx@0.18.5` (not SheetJS CDN tarball). Reason: reproducible lockfile, offline installs. Revisit if SheetJS-specific features are needed.
- **D-005** Phase 1 uses a **single worker** (`query.worker.ts`) for both parsing and DuckDB. Parser-worker split deferred until proven necessary.
- **D-006** DuckDB-WASM bundle: use **eh** (exception-handling) variant, assets resolved via Vite `?url` imports so no runtime CDN fetches occur.
- **D-007** `tsconfig.json` strictness: `strict: true`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `exactOptionalPropertyTypes`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`.

## 2026-04-13

- **D-008** Type probe threshold: `PROBE_MIN_RATIO = 0.9`. A column is classified as numeric / date if ≥90% of non-empty canonical values parse. Rationale: tolerates pivot-table artefacts (`Genel Toplam`, `(boş)`) that would otherwise force a whole column to stay VARCHAR. Outliers become NULL in the typed view.

## 2026-04-14

- **D-009** Phase 6 scope extended (Plan A): add **column type override** (manual type reclassification with format picker) and **value grouping** (categorical synonym mapping + numeric bucketing via `QuerySpec.bins`). Rationale: requested to close filter-UX gap without opening a dedicated phase; both features sit naturally alongside existing Smart Features (profiling + Query Builder). Value grouping is query-time only — source data is never mutated.

- **D-010** Phase 6 scope further extended: add **multi-select distinct-value filter** UI for VARCHAR columns (Excel-style per-column popover with search + scrollable checkbox list). Backend already supports `in` / `not_in` operators; new work is a worker-side distinct-values query (TOP-N with total cardinality + server-side search fallback for high cardinality) plus a new `ColumnFilterPopover` component that produces a single `{ operator: 'in', value: [...] }` chip. Natural fit with value grouping — the checkbox list shows consolidated labels after synonym mapping is applied.

## 2026-04-15

- **D-011** `DataTable` page size reduced from 100 → 25. Rationale: 100 rows overflow typical widget height on the default grid layout; 25 keeps every page visible without scrolling inside the widget and matches common BI conventions.
- **D-012** Multi-select filter chip label format: **numeric-only** — `"Üretici: 3"`, not `"Üretici: 3 selected"`. Rationale: locale-independent, shorter chip.
- **D-013** Multi-select filter popover: **show a count badge next to each value** (Excel pivot style). Rationale: gives the user at-a-glance frequency so they can prioritise high-cardinality values before applying. The count already ships in the `distinctValues` RPC response — no extra round trip.
