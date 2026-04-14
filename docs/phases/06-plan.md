# Phase 6 — Smart Features · Plan

**Branch:** `phase/06-smart-features`
**Depends on:** Phase 5 (merged as `phase-05-complete`)

---

## Scope

Per brief §5 Phase 6, plus extensions:

- **D-009** — column type override + value grouping (categorical synonym mapping + numeric bucketing)
- **D-010** — multi-select distinct-value filter (Excel-style per-column checkbox popover)

## Goals

1. **Data profiling on upload** — type inference, null ratio, cardinality, semantic type hints; **sampling-based**, never a full scan
2. **Multi-select distinct-value filter** for VARCHAR columns — Excel-style popover with search + scrollable checkbox list
3. **Column type override** — manual reclassification (text / numeric / date+format) via per-column settings popover; persists in dataset state; invalid values → NULL
4. **Value grouping within a column**
   - Categorical synonym mapping (`ist`, `İstanbul`, `istanbul` → `Istanbul`) applied query-time as `CASE WHEN`
   - Numeric bucketing (age groups, revenue bands) via new `QuerySpec.bins` field
5. **Query Builder UI** — no-code group-by + metric + aggregation picker; **this also delivers the "add chart" UI the user asked for**
6. **Optional "Show SQL" toggle** — for power users

No mutation of source data at any step — all transforms are query-time.

---

## Implementation sequence

### Step 1 — Profiling foundation

**New:** `src/engine/profiler.ts`, `src/workers/query.worker.ts` extension

- Worker RPC `profileDataset(datasetId)` → returns `ColumnProfile[]`:
  ```ts
  type ColumnProfile = {
    name: string;
    sqlType: string;
    nullRatio: number;
    distinctCount: number;       // estimated from sample
    semanticHint?: 'country' | 'currency' | 'email' | 'date' | 'id';
    sampleValues: string[];      // top 20 for UI previews
  };
  ```
- Sample policy: `SELECT ... USING SAMPLE 10000 ROWS`. Results cached per dataset in the worker (invalidated on type override).
- Invoked automatically after upload parse; profile stored on `DatasetEntry`.

### Step 2 — Multi-select distinct-value filter (D-010) ← **user priority**

**New:** `src/features/filters/ColumnFilterPopover.tsx`, `distinct-values` worker RPC

- Worker RPC `distinctValues({ source, column, search?, limit })` →
  `{ values: Array<{ value: string; count: number }>; hasMore: boolean }`
  - Uses `GROUP BY column ORDER BY count DESC LIMIT :limit` (default 200)
  - With `search`: `WHERE column ILIKE '%search%'`
  - Never returns the raw column scan; aggregates server-side
- `ColumnFilterPopover` component:
  - Column-name header (e.g. `Üretici`)
  - Search input (debounced 200 ms)
  - Scrollable checkbox list with count badges
  - Apply button → emits `{ operator: 'in', value: selectedValues }` filter; Cancel closes
- `FilterBar` gains a compact "by column" entry: clicking a column chip opens `ColumnFilterPopover`
- Existing ad-hoc "+ Filter" popover remains for non-equality operators
- `FilterChip` gets a compact render for `in` filters (`Üretici: 3 selected`)

### Step 3 — Column type override (D-009)

**New:** `src/features/columns/ColumnSettingsPopover.tsx`, dataset-store actions

- Per-column settings popover reachable from column header / dashboard column list
- User picks target type (text / numeric / date with format) — persisted in `DatasetEntry.overrides`
- Worker rebuilds typed view: `CREATE OR REPLACE VIEW <id>__typed AS SELECT TRY_CAST(col AS T) AS col, ...`
- Override invalidates profile cache for that column; profile re-runs
- Filter type-awareness (`opsForType` in `FilterBar`) reads from the overridden type

### Step 4 — Value grouping (D-009)

**New:** `src/features/columns/ValueGroupingEditor.tsx`; `QuerySpec` extension

- `QuerySpec` gains optional `transforms?: ColumnTransform[]` field:
  ```ts
  type ColumnTransform =
    | { kind: 'map'; column: string; mapping: Record<string, string>; fallback?: 'as_is' | 'other' }
    | { kind: 'bin'; column: string; bins: Array<{ min?: number; max?: number; label: string }> };
  ```
- Worker SQL generation: wraps selected column in `CASE WHEN ... THEN 'Istanbul' ... END AS column`
- Editor UI: categorical mode = two-column mapping table with "merge into"; numeric mode = bin editor with labels
- Transforms persist in `DatasetEntry` and apply to every widget's QuerySpec automatically
- Multi-select filter list (Step 2) shows consolidated labels after mapping is applied

### Step 5 — Query Builder UI (delivers "add chart")

**New:** `src/features/query-builder/QueryBuilder.tsx`, widget add flow

- "Add widget" button on dashboard header opens a modal
- Picker: widget type (KPI / bar / line / pie / table)
- For charts: group-by column + metric column + aggregation picker (sum / avg / count / ...)
- Live preview pane rendering the target widget with the built spec
- On save: append a new widget entry to dashboard state + default position; Dexie `layouts` updates
- Widgets gain a "Configure" action in `WidgetContainer` menu to re-open the builder

### Step 6 — Show SQL toggle

**New:** dev-panel toggle in widget menu

- Reveals the SQL string the worker executed for the widget's current spec
- Read-only; copy-to-clipboard button
- Gated by a user preference in `ui-store`

---

## Success criteria (from brief §5, Phase 6)

| Criterion | How verified |
|---|---|
| Auto-detected column types in < 1 s after upload | Manual: upload 100 k row CSV, observe profile popover |
| Override mis-typed column | Manual: set numeric col → text, filter UI updates |
| Group city synonyms, list collapses | Manual: map `ist`/`istanbul` → `Istanbul`, check checkbox filter |
| Build a custom chart via UI only | Manual: add widget, pick group-by + metric, save |
| Multi-select checkbox filter (D-010) | Manual: open column popover, search, check 3 values, Apply, chip shows "3 selected" |

Full phase gate: `tsc --noEmit`, `vitest run`, `eslint .`, `npm run build`.

---

## New tests (vitest)

- `profiler.test.ts` — type inference + cardinality estimation on a fixture dataset
- `distinct-values.test.ts` — worker RPC returns top-N with counts, search filters correctly
- `value-grouping.test.ts` — `CASE WHEN` generation + numeric bin SQL
- `query-spec-transforms.test.ts` — hash stability when `transforms` array reorders (use existing order-invariant hash path)

---

## Risks / notes

- Profiling cost on upload: must stay under 1 s for 100 k rows. If DuckDB `USING SAMPLE` proves insufficient, fall back to `LIMIT + TABLESAMPLE BERNOULLI`.
- Query builder is the largest step — may need to split commits across sub-features (picker, preview, save flow).
- Adding `transforms` to `QuerySpec` changes the cache key surface. Hash function already handles optional fields, but add a targeted test.
- Filter chip label for large `in` sets must stay compact (screenshot style: `Üretici: 3 selected`).

---

## Delivery order rationale

Step 2 (multi-select filter) ships early because it was the user's explicit request and has the fewest dependencies. Steps 3–4 can evolve it without breaking chips. Step 5 (Query Builder) also answers the earlier "grafik ekleme kısmı nerde" question.
