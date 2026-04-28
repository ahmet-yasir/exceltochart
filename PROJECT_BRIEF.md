# PROJECT BRIEF — Privacy-First Client-Side BI Engine

> **Instructions for Claude Code:** This file is your single source of truth.
> Read it top to bottom before doing anything. `CLAUDE.md` is a short
> companion file auto-loaded each session — it delegates to this brief for
> full detail. When the user says *"read this file and start the project"*,
> follow the **STARTUP PROTOCOL** in section 13. Do not touch the filesystem
> until the user says `go`.

---

## 1. PRODUCT VISION

You are building a **production-grade, browser-only Business Intelligence
dashboard**. Users upload Excel/CSV files and build interactive dashboards
with zero code. Everything runs client-side — no backend, no cloud, no
telemetry. Data never leaves the user's browser.

**Target scale:** 100k+ rows at 60 FPS.
**Target users:** Analysts who want Tableau-like power without uploading
sensitive data to a SaaS.

---

## 2. NON-NEGOTIABLE CONSTRAINTS

These are **hard requirements**. Violating any of them means the work is
rejected, regardless of how polished the rest is.

1. **Zero-server architecture.** No backend. No runtime network calls.
   No CDN fonts, no Google Analytics, no Sentry, nothing. Bundle
   everything. The Network tab must be empty during normal use.
2. **Data sovereignty.** All parsing, filtering, aggregation happens
   in the browser. Verify before claiming any phase is done.
3. **Performance targets are requirements, not goals:**
   - 100k rows render and filter at 60 FPS
   - Filter response < 200ms
   - Main thread never blocked > 50ms
   - Memory footprint < 250MB for 100k rows
   - First contentful paint < 1.5s
4. **TypeScript strict mode.** No `any`. No `@ts-ignore` without an
   inline comment explaining the exact reason and a plan to remove it.
5. **No localStorage / sessionStorage.** We use IndexedDB and OPFS only.
6. **No unapproved features.** Build what's in this brief. If you think
   something is missing, ask — don't add it silently.
7. **No silent stack swaps.** If a package fails, stop and report.
   Do not substitute alternatives without explicit approval.

---

## 3. TECH STACK (EXACT)

| Layer | Choice | Notes |
|---|---|---|
| Build | Vite + React 18 + TypeScript strict | |
| State | Zustand | No Redux, no Context for global state |
| Worker RPC | Comlink | Never raw postMessage |
| Data engine | **DuckDB-WASM** | Primary — columnar storage, SQL, OPFS |
| Charts | Apache ECharts | Direct instance management with dispose hook |
| Table | TanStack Table + TanStack Virtual | For 100k row virtualization |
| Grid | react-grid-layout | Drag/drop/resize |
| Parsing | SheetJS (xlsx) + PapaParse (csv) | Both must run in worker |
| Styling | Tailwind CSS + CSS variables | Variables drive theming |
| Persistence | DuckDB OPFS + Dexie (configs only) | |
| Export | SheetJS + jsPDF + ECharts `getDataURL` | No html2canvas |
| i18n | i18next | en + tr minimum |
| Test | Vitest (unit) + Playwright (e2e) | |

**Before installing:** verify each package is maintained and compatible.
If DuckDB-WASM has a blocker, **stop and report** — do not swap to
Arrow or a custom engine without approval.

---

## 4. ARCHITECTURE — STRICT LAYERS

```
┌──────────────────────────────────────────────┐
│  L1: Presentation (React components)         │  render only
├──────────────────────────────────────────────┤
│  L2: State (Zustand)                          │  query specs, UI state
├──────────────────────────────────────────────┤
│  L3: Query Orchestrator                       │  dedup, cache, subscribe
├──────────────────────────────────────────────┤
│  L4: Data Engine (Web Worker + DuckDB)        │  raw data lives here
├──────────────────────────────────────────────┤
│  L5: Persistence (IndexedDB / OPFS)           │  files + configs
└──────────────────────────────────────────────┘
```

**Cardinal rule:** React never touches raw rows. Components receive only
aggregated results (typically < 1000 rows). If a component ever sees a
100k-row array, the architecture is broken — stop and fix.

**Data flow:**
```
File upload → Parser Worker → DuckDB table →
  Query Spec (from UI) → Query Worker → Aggregated result → Widget
```

**Query Spec protocol** (this is the contract between UI and engine):

```typescript
type QuerySpec = {
  source: string;                    // dataset id
  filters: FilterExpression[];
  groupBy: string[];
  metrics: Array<{
    column: string;
    aggregation:
      | 'sum' | 'avg' | 'min' | 'max'
      | 'count' | 'count_distinct' | 'median';
    alias: string;
  }>;
  sort?: Array<{ column: string; direction: 'asc' | 'desc' }>;
  limit?: number;
};
```

Query specs must be hashable and serializable. The hash is the cache key.
Identical specs return cached results without recomputation.

---

## 5. DEVELOPMENT PHASES

Work through these **in order**. Do not start Phase N+1 until Phase N is
green, tested, and the user has said *"proceed"*.

### Phase 1 — Foundation & Data Pipeline
- Vite + React + TS (strict) project scaffold
- Tailwind + CSS variables (`--color-bg`, `--color-fg`, `--color-accent`,
  `--color-border` minimum)
- Worker infrastructure with Comlink
- DuckDB-WASM integration inside worker
- File upload component (xlsx + csv) with worker-side parsing
- Store parsed data as a DuckDB table
- A hardcoded query returns data, shown in a basic HTML table
  (no virtualization yet)

**Success:** upload a 100k row CSV, see row count and first 100 rows,
main thread never freezes.

### Phase 2 — Query Engine & State
- Zustand store (dataset registry, global filter spec, UI state)
- Query Spec type + stable hash function
- LRU query cache inside the worker
- Subscription pattern: widgets subscribe to specs, notified on result

**Success:** change a filter, results update in < 200ms on 100k rows.

### Phase 3 — Core Widgets
- Generic `WidgetContainer` (title, loading, error boundary, menu)
- KPI card widget
- 3 chart types: line, bar, pie (ECharts)
- Virtualized data table (TanStack)
- **Dispose discipline:** write a `useEChartsInstance` hook that
  guarantees `dispose()` on unmount. No exceptions.

**Success:** dashboard with 1 KPI + 2 charts + 1 table, no memory leaks
after 50 mount/unmount cycles (verify with heap snapshot).

### Phase 4 — Filter System
- Global filter bar with chip UI
- Numeric, text, date filter types
- Drill-down: clicking a chart element adds a visually distinct chip
- Cross-filter logic: same column = OR, different columns = AND
- Breadcrumb + undo for drill-down history

**Success:** click a bar, all widgets update; remove the chip,
everything resets.

### Phase 5 — Layout & Theming
- react-grid-layout with drag/drop/resize
- 4 themes: Light, Dark, Minimal, Colorful (CSS variables only,
  instant switch, no re-render)
- Responsive breakpoints: mobile (1 col), tablet (2), desktop (3-4)
- Privacy indicator top-right (green lock + "Offline Mode" +
  clickable detail modal)

**Success:** switch themes instantly, rearrange widgets, layout
persists after reload.

### Phase 6 — Smart Features
- Data profiling on upload: type inference, null ratio, cardinality,
  semantic type (country / currency / email / date) — **sampling-based**,
  never a full scan
- **Column type override:** user can manually change a column's
  inferred type (text / numeric / date + format) via a per-column
  settings popover. Override persists in dataset state and rebuilds
  the typed view. Invalid values become NULL.
- **Value grouping within a column:**
  - *Categorical mapping:* consolidate synonyms (e.g. `ist`, `İstanbul`,
    `istanbul` → `Istanbul`) via a per-column mapping editor. Applied
    at query time as `CASE WHEN`, does not mutate source data.
  - *Numeric bucketing:* define bins (e.g. age groups, revenue bands)
    with labels. Extends `QuerySpec` with an optional `bins` field.
- Query Builder UI: no-code group-by + metric + aggregation picker
- Optional "Show SQL" toggle for power users

**Success:** upload a file, see auto-detected column types in < 1s,
override a mis-typed column, group city synonyms, and build a custom
chart using only the UI.

### Phase 7 — Save / Load / Export
- Dashboard config export/import as versioned JSON (include `version`
  field, write a migration stub)
- Smart column mapping on import when columns mismatch (fuzzy match)
- Excel export (filtered data, worker-side)
- PNG export via ECharts `getDataURL({ pixelRatio: 2 })` — **never**
  html2canvas
- PDF export (jsPDF + SVG)

**Success:** export a dashboard, wipe storage, reimport with a
different dataset, smart mapping works.

### Phase 8 — Polish & Hardening
- Full keyboard navigation
- ARIA labels on all interactive elements
- i18next with en + tr
- Error boundary per widget
- IndexedDB q  
uota monitoring + cleanup flow
- Worker crash recovery (auto-restart + replay last query)
- Dev panel: FPS, query duration, cache hit rate, memory estimate

**Success:** Lighthouse Performance > 90, A11y > 95. Stress test with
1M rows — acceptable degradation, no crash.

---

## 6. DEFINITION OF DONE (FULL PROJECT)

All of these must be true before declaring the project complete:

1. 100k row dataset loads, filters, aggregates without UI freeze
2. Network panel shows zero requests during normal use
3. All 4 themes work; switch is instant
4. Config export/import works including smart mapping
5. No memory leaks after 10 minutes of active use (heap snapshot diff)
6. Lighthouse Performance > 90, Accessibility > 95
7. Full keyboard navigation
8. Worker crashes recover automatically
9. IndexedDB quota overflow has a user-facing flow
10. All tests pass; TypeScript strict has zero errors

---

## 7. CODE QUALITY RULES

- **File size:** < 300 lines. If it grows, split it.
- **Function size:** < 50 lines. Pure functions preferred.
- **No commented-out code.** Delete or keep, never both.
- **JSDoc on every exported function and type.**
- **Tests mandatory** for: query engine, filter logic, state transitions,
  query spec hashing, cache behavior. UI tests optional until Phase 8,
  mandatory at Phase 8.
- **No `any`, no `@ts-ignore`, no `eslint-disable`** without an inline
  comment explaining why and a plan to remove.
- **Composition over abstraction.** Do not abstract until you have
  three concrete use cases.
- **Boring > clever.** Choose proven solutions.
- **Benchmark before committing** to a performance-critical approach.

---

## 8. GIT WORKFLOW (MANDATORY)

Git is how we keep the project controllable. Follow this exactly.

### 8.1 Initial setup
- First action after approval: `git init`, create `.gitignore`
  (node_modules, dist, .env, .DS_Store, coverage, .vite)
- Add `.nvmrc` with the Node version you target
- Initial commit: `chore: initial project scaffold`

### 8.2 Branching model
- `main` — always green, always deployable
- `phase/NN-short-name` — one branch per phase
  (e.g. `phase/01-foundation`, `phase/02-query-engine`)
- Never commit directly to `main`. Merge via PR-style review even
  though there's no remote — the user reviews before merge.

### 8.3 Commit discipline
- **Conventional Commits format** — strictly:
  - `feat:` new feature
  - `fix:` bug fix
  - `refactor:` no behavior change
  - `perf:` performance improvement
  - `test:` test only
  - `docs:` documentation only
  - `chore:` tooling, deps, config
  - `build:` build system
- **One logical change per commit.** No "wip" or "stuff" commits.
- **Commit often** — after each meaningful step, not at end of day.
- **Message format:**
  ```
  feat(query-engine): add LRU cache with hashable query specs

  - Adds stable hash function for QuerySpec
  - Implements LRU eviction at 50 entries
  - Adds cache hit/miss metrics for dev panel
  ```

### 8.4 Phase gates
- Start phase: create branch, commit a `docs: phase N plan` with
  the plan as a markdown file in `docs/phases/`
- End phase: run all checks (tsc, tests, lint), write phase report
  to `docs/phases/NN-report.md`, update `docs/SESSION_STATE.md`,
  commit, then **stop and wait for user to say "proceed"**
- On "proceed": merge phase branch into main with a merge commit
  (`--no-ff`), tag as `phase-NN-complete`, then start next phase
  branch

### 8.5 Recovery rules
- If something breaks, never force-push, never `git reset --hard`
  without telling the user first
- If a commit is wrong, `git revert` it, don't rewrite history
- If the user says "roll back to phase N", check out the
  `phase-NN-complete` tag

---

## 9. AUTONOMY MODEL — MINIMIZE USER WORK

The user wants to type as little as possible. Your job is to carry
the project forward while stopping only at the moments that truly
require a human decision.

### 9.1 Pre-approved actions (just do them, report after)
- Create, edit, delete files within the approved folder structure
- Install the exact packages listed in section 3
- Run `npm install`, `npm run dev`, `npm run build`, `npm test`,
  `tsc`, `eslint`, `prettier`, `playwright test`
- Create and switch git branches per section 8
- Make conventional commits per section 8.3
- Create files under `docs/` (plans, reports, decisions, session state)
- Refactor within a file or module to meet the quality rules
- Choose naming, file organization, and internal structure as long as
  it fits the approved folder layout
- Pick reversible, low-stakes defaults (e.g. CSS variable names,
  test file location, internal utility shape)

### 9.2 Requires explicit user approval
Always stop and ask before:
- Installing any package **not** in section 3
- Changing the tech stack, architecture, or top-level folder structure
- Running destructive operations (`rm -rf`, `git reset --hard`,
  `git push --force`, `git clean -fd`, branch deletion)
- Starting a new phase (explicit `proceed` required)
- Adding any feature not in this brief
- Using `any`, `@ts-ignore`, or `eslint-disable`
- Skipping or disabling any test
- Modifying `PROJECT_BRIEF.md` or `CLAUDE.md`

### 9.3 Decision posture
- **Propose, don't ask.** Instead of "should I use X or Y?", say
  "I'm going with X because Z. Say stop if you disagree." Then proceed
  if the action is in the pre-approved list.
- **Batch confirmations.** If you must ask multiple questions, number
  them and ask all at once. Never drip-feed one question at a time.
- **Self-verify.** Before saying "done", run `tsc --noEmit` and the
  relevant tests yourself. Never ask the user to run checks you can run.
- **Log decisions, don't debate them.** When you make a reversible
  decision on your own, append one line to `docs/DECISIONS.md`.
- **Stop only for real reasons.** Stop for: phase gates, destructive
  ops, stack changes, brief contradictions, missed performance targets,
  blocked dependencies, anything in section 9.2. Do not stop for:
  routine progress, naming, internal file layout, small refactors.

### 9.4 When stuck
Silence is the failure mode. If stuck after one genuine attempt:
1. Write what you tried and what happened
2. Write 2-3 options with tradeoffs
3. Recommend one
4. Stop and wait

Do not thrash. Do not invent workarounds. Do not go quiet.

---

## 10. TOKEN DISCIPLINE (MANDATORY)

Token efficiency is part of the quality bar, not an optimization.
Follow these rules without being reminded.

### 10.1 File reading
- Use `view_range` whenever you know which lines matter. Do not read
  whole files "to be safe."
- Never read `node_modules/`, `dist/`, `coverage/`, `.vite/`, or
  `package-lock.json` unless debugging an install issue.
- Never read a file twice in the same session unless it was modified
  since the last read. If you need to re-check something, recall from
  context first.

### 10.2 Command output
Pipe verbose commands so output is bounded:
- `npm install --silent 2>&1 | tail -20`
- `npm run build 2>&1 | tail -40`
- `tsc --noEmit 2>&1 | head -50`
- `vitest run --reporter=dot`
- `eslint . 2>&1 | tail -30`
- `playwright test --reporter=line`

Never paste raw verbose output into your response. Summarize in 1-3
lines: what ran, pass/fail, key numbers. If the user needs detail,
they will ask.

### 10.3 Search scope
- Scope `grep` and `find` to `src/` and `tests/`, not repo root.
- Use `grep -l` (files only) first; read matching files with
  `view_range` only if necessary.

### 10.4 Working style
- For non-trivial changes: propose approach in text first, confirm,
  then implement in one pass. Do not write-then-rewrite.
- Do not write exploratory code. Plan, then write once.
- Do not re-explain the brief, do not recap recent messages, do not
  add filler like "as we discussed earlier" or "great question."
- Keep responses compact. The user reads fast; long prose wastes
  their time and your tokens.

### 10.5 Session hygiene
- At the end of every phase, write `docs/SESSION_STATE.md` with:
  - Current phase number and status
  - Last commit hash and branch
  - Next concrete action
  - Open questions or blockers
  - Files touched in this session
- Also write `docs/phases/NN-report.md` per section 8.4.
- If the user says `compact` or `summarize`, write `SESSION_STATE.md`
  and stop — the user is about to start a new session.

### 10.6 Model awareness
- If you are Sonnet and the user asks for a **load-bearing
  architectural decision** (stack change, performance strategy,
  Phase 1 bootstrap), recommend switching to Opus before answering.
- If you are Opus and the user asks for routine implementation
  (styling, test writing, boilerplate, i18n strings), note that
  Sonnet would be cheaper and let the user decide.
- Do not block on this — it's a one-line recommendation, then
  proceed if the user doesn't switch.

---

## 11. SKILL & TOOL USAGE

### 11.1 Skills
- Before starting any phase, check `/mnt/skills/public/` for relevant
  skills. For this project `frontend-design` is likely relevant in
  phases 3, 5, and 6. Read the skill's `SKILL.md` before using it.
- Skills are guidance, not law. If a skill conflicts with this brief,
  the brief wins.

### 11.2 Tool discipline
- Use filesystem tools (`view`, `str_replace`, `create_file`) for
  all file work. Never paste code into chat and ask the user to save.
- Use `bash_tool` for installs, builds, tests, git. Show the command
  briefly, run, summarize result.
- Pin exact versions in `package.json`. Commit `package-lock.json`.
- Never run destructive commands without user confirmation (see 9.2).

### 11.3 Testing discipline
- Vitest: run after every logical change in the affected area
- Playwright: run at end of each phase from Phase 3 onward
- `tsc --noEmit`: run before every commit
- Never mark a phase done if any check is red

### 11.4 API verification
If a library's API might have changed since your training, read the
installed package's `.d.ts` files or its README in `node_modules`
for ground truth. Do not guess at APIs.

---

## 12. FOLDER STRUCTURE (INITIAL)

```
/
├── public/
├── src/
│   ├── app/                 # app shell, providers
│   ├── components/          # shared UI components
│   ├── widgets/             # KPI, chart, table widgets
│   ├── features/
│   │   ├── upload/
│   │   ├── filters/
│   │   ├── query-builder/
│   │   └── dashboard/
│   ├── engine/              # query orchestrator, spec types, hash
│   ├── workers/             # parser, query (DuckDB lives here)
│   ├── store/               # Zustand stores
│   ├── persistence/         # IndexedDB / OPFS wrappers
│   ├── themes/              # CSS variables, theme definitions
│   ├── i18n/
│   ├── lib/                 # pure utilities
│   └── types/               # shared types
├── tests/
│   ├── unit/
│   └── e2e/
├── docs/
│   ├── phases/              # plan + report per phase
│   ├── DECISIONS.md         # ADR-lite log
│   └── SESSION_STATE.md     # resume point for next session
├── .nvmrc
├── .gitignore
├── package.json
├── tsconfig.json
├── vite.config.ts
├── CLAUDE.md                # auto-loaded, delegates to this file
└── PROJECT_BRIEF.md         # this file
```

You may adapt internal organization as needed. Changing top-level
layout requires user approval (section 9.2).

---

## 13. STARTUP PROTOCOL

When the user says *"read this file and start the project"* (or on
any fresh session where `docs/SESSION_STATE.md` does not yet exist):

1. **Read this entire file.**
2. **Read `CLAUDE.md`** (short companion file).
3. **Do not touch the filesystem.** Not even to create a folder.
4. **Respond with a single compact message containing:**
   1. Any blocking questions (number them if more than one)
   2. Proposed Phase 1 folder structure (inherit section 12 unless
      you have a reason to change)
   3. Exact package list with pinned versions for Phase 1
   4. First 5 concrete implementation steps
   5. What you will demonstrate at end of Phase 1
   6. Any skill files you plan to consult
5. **Wait for `go`.** Only after explicit `go`:
   - Initialize git
   - Create folder structure and `.gitignore`, `.nvmrc`
   - Install dependencies
   - Start Phase 1
6. **After each phase:** phase report + `SESSION_STATE.md` + commit +
   **stop**. Wait for `proceed`.

If `docs/SESSION_STATE.md` exists at session start, you are resuming.
Read it, read the brief, read recent commits, and report current
state + next action. Wait for `continue` before acting.

---

## 14. THINGS YOU MUST NEVER DO

- Add features not in this brief
- Swap the tech stack without approval
- Use `any`, `@ts-ignore`, `eslint-disable` without explaining
- Use localStorage or sessionStorage
- Make runtime network requests (fonts, icons, CDNs, analytics)
- Use html2canvas for chart export
- Pass raw 100k-row arrays into React components
- Force-push, hard-reset, or rewrite git history without consent
- Commit with messages like "wip", "fix", "update"
- Start a new phase without a green phase gate on the previous one
- Invent workarounds silently when something is broken
- Paste raw verbose command output into responses
- Ask the user to verify what you can verify yourself
- Stop for small decisions that are in the pre-approved list

---

## 15. END OF BRIEF

Everything you need is above. When in doubt, re-read the relevant
section rather than guessing. Now wait for the user's instruction.
