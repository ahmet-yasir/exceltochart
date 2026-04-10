# Claude Code Instructions

> This file is auto-loaded by Claude Code at the start of every session.
> It is intentionally short. The full project specification is in
> `PROJECT_BRIEF.md` — always read that file before any action.

---

## FIRST ACTIONS IN EVERY SESSION

1. Read `PROJECT_BRIEF.md` in full.
2. Read `docs/SESSION_STATE.md` if it exists — it tells you where the
   previous session left off.
3. Read `docs/DECISIONS.md` if it exists — it contains resolved
   architectural decisions you must respect.
4. Check current git branch and last 5 commits to understand context.
5. Report current phase and proposed next action. **Wait for user
   confirmation before touching the filesystem.**

---

## TOKEN DISCIPLINE (MANDATORY)

Token efficiency is part of the quality bar. Follow these rules without
being reminded.

### File reading
- Use `view_range` whenever you know which lines you need. Do not read
  whole files "to be safe."
- Never read `node_modules/`, `dist/`, `coverage/`, `.vite/`,
  `package-lock.json` (except when debugging an install issue), or
  any lockfile unless the user explicitly asks.
- Never read a file twice in the same session unless it was modified
  since the last read.

### Command output
- Pipe verbose commands to limit output:
  - `npm install --silent 2>&1 | tail -20`
  - `npm run build 2>&1 | tail -40`
  - `tsc --noEmit 2>&1 | head -50`
  - `vitest run --reporter=dot`
  - `eslint . 2>&1 | tail -30`
- Never paste raw verbose output into your response. Summarize.
- If a command produces > 100 lines and you need all of it, save to
  a tmp file and `grep` / `view_range` it.

### Search scope
- Scope `grep` / `find` to `src/` and `tests/`, not the repo root.
- Use `grep -l` (files only) first; only read matching files fully if
  necessary.

### Working style
- Prefer discussing approach in text before writing code for any
  non-trivial change. Confirm approach with the user, then implement
  in one pass.
- Do not write code to "explore" — plan first, write once.
- Do not re-explain things the user already knows. No filler, no
  recaps of the brief, no "as we discussed earlier."

### Session hygiene
- At the **end of every phase**, write `docs/SESSION_STATE.md` with:
  - Current phase and status
  - Last commit hash
  - Next concrete action
  - Any open questions or blockers
  - Files modified in this session
- At the end of every phase, also write `docs/phases/NN-report.md`
  per the brief.
- If the user says `compact` or `summarize`, compress the current
  conversation state into `docs/SESSION_STATE.md` and stop.

---

## MODEL USAGE HINTS

You may be running as Opus or Sonnet. Behave accordingly:

- **Opus work:** architectural planning, Phase 1 setup, debugging
  performance issues, reviewing phase reports, resolving ambiguities
  in the brief.
- **Sonnet work:** routine feature implementation, test writing,
  refactoring, styling, i18n strings, boilerplate.
- If the user is on Sonnet and asks for an architectural decision that
  feels risky, **recommend switching to Opus** before answering. Do
  not make load-bearing architectural choices silently on Sonnet.

---

## AUTONOMY RULES

The user wants minimal friction. Reduce what they have to do by:

1. **Not asking trivial questions.** If the brief answers it, follow
   the brief. If a decision is reversible and low-stakes, make it and
   note it in `docs/DECISIONS.md`.
2. **Proposing, not asking.** Instead of "should I use X or Y?", say
   "I'm going with X because Z. Say stop if you disagree." Then proceed.
3. **Batching confirmations.** If you have 5 small questions, ask them
   all at once in a numbered list — not one by one.
4. **Self-verifying.** Before saying "done", run `tsc --noEmit` and
   relevant tests yourself. Never ask the user to verify what you can
   verify.
5. **Stopping only when necessary.** Stop for: phase gates, destructive
   operations, stack changes, brief contradictions, performance target
   failures. Do not stop for: routine progress, small decisions, naming,
   file organization within approved structure.

---

## ALLOWED WITHOUT ASKING

These are pre-approved. Just do them and report after:

- Create/edit/delete files within the approved folder structure
- Install exact packages from the brief's tech stack
- Run `npm install`, `npm run dev`, `npm run build`, `npm test`,
  `tsc`, `eslint`, `prettier`, `playwright test`
- Create git branches per the brief's branching model
- Make conventional commits per the brief's commit rules
- Create files in `docs/` (phase reports, decisions, session state)
- Refactor within a file or module to meet the brief's quality rules

## REQUIRES USER APPROVAL

Always stop and ask before:

- Installing any package not in the brief's tech stack
- Changing the tech stack, architecture, or folder structure
- Running destructive git commands (`reset --hard`, `push --force`,
  `clean -fd`, branch deletion)
- Running `rm -rf` on anything
- Starting a new phase (explicit `proceed` required)
- Adding features not in the brief
- Using `any`, `@ts-ignore`, or `eslint-disable`
- Skipping or disabling any test
- Modifying `PROJECT_BRIEF.md` itself

---

## PHASE WORKFLOW (SHORT VERSION)

For each phase:

1. Create branch `phase/NN-short-name`
2. Write `docs/phases/NN-plan.md`, commit as `docs: phase NN plan`
3. Implement in small commits, conventional format
4. Run full checks: `tsc --noEmit`, tests, lint
5. Write `docs/phases/NN-report.md`
6. Update `docs/SESSION_STATE.md`
7. Commit report, **stop**, wait for `proceed`
8. On `proceed`: merge to main with `--no-ff`, tag
   `phase-NN-complete`, start next phase

---

## CRITICAL REMINDERS

- **Zero runtime network calls.** Not even fonts.
- **No localStorage or sessionStorage.** IndexedDB / OPFS only.
- **Silence is the failure mode.** If stuck, report. Never invent
  workarounds silently.
- **React never touches raw rows.** Aggregated results only.
- **Dispose discipline.** Every ECharts instance must call `dispose()`.

When in doubt, re-read the relevant section of `PROJECT_BRIEF.md`.
