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
