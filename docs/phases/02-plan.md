# Phase 2 — Query Engine & State

## Goal

Build the query orchestration layer between UI and DuckDB. Components
describe *what* data they need via a `QuerySpec`; the engine handles
dedup, caching, and notification.

**Success criterion:** change a filter, results update in < 200ms on
100k rows.

## Deliverables

### 1. QuerySpec type + stable hash

- `src/types/query.ts` — `QuerySpec`, `FilterExpression`, `QueryResult`
- Stable JSON hash (deterministic key ordering) for cache lookups
- Specs are serializable and Comlink-safe

### 2. Zustand dataset registry

- Refactor `dataset-store.ts` → full registry supporting multiple datasets
- Track per-dataset metadata: id, fileName, rowCount, columns, status
- Global filter spec state
- Active dataset selector

### 3. LRU query cache (worker-side)

- Fixed-size Map (≤64 entries) inside the worker
- Key = spec hash, value = aggregated result
- Cache invalidated when dataset changes (re-upload)

### 4. Query execution in worker

- `executeQuery(spec: QuerySpec): Promise<QueryResult>` via Comlink
- Translates QuerySpec → SQL string
- Returns aggregated rows (never raw data to React)

### 5. Subscription pattern

- `useQueryResult(spec)` hook
- Widgets declare their spec, hook manages lifecycle
- Re-executes when spec changes (filter update, dataset switch)
- Returns `{ data, isLoading, error }`

## Files to create/modify

| File | Action |
|---|---|
| `src/types/query.ts` | Create — QuerySpec, FilterExpression, QueryResult |
| `src/store/dataset-store.ts` | Rewrite — multi-dataset registry |
| `src/workers/query.worker.ts` | Extend — executeQuery, LRU cache |
| `src/engine/worker-client.ts` | Extend — expose executeQuery |
| `src/hooks/useQueryResult.ts` | Create — subscription hook |
| `src/engine/spec-hash.ts` | Create — deterministic hash |

## Implementation order

1. Types (query.ts)
2. spec-hash
3. Worker executeQuery + LRU cache
4. Dataset store rewrite
5. worker-client extension
6. useQueryResult hook
7. Integration test with BasicTable

## Risks

- QuerySpec → SQL translation must prevent injection (parameterized or
  identifier-safe escaping)
- LRU eviction under rapid filter changes — debounce at hook level
