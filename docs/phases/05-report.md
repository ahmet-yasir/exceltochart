# Phase 5 — Layout & Theming · Report

**Branch:** `phase/05-layout-theming`
**Status:** complete, awaiting `proceed`

---

## Delivered

### 1. Four-theme token system
- `src/themes/tokens.css` — Light (`:root`), Dark, Minimal, Colorful blocks driven by `[data-theme="..."]` selectors. Extended tokens: `--color-card`, `--color-hover`, `--color-shadow`, `--color-accent-subtle`, `--color-chart-1..6`.
- `src/themes/theme-config.ts` — `ThemeName` union, `THEME_META` metadata (inline-SVG icons, no network), `applyTheme()` imperative helper, `CHART_PALETTES` for ECharts.
- Theme swap is a single `document.documentElement.setAttribute('data-theme', name)` — no React re-render.

### 2. Responsive grid layout
- `src/features/dashboard/DashboardGrid.tsx` — wraps `ResponsiveGridLayout` with breakpoints `lg:1200 / md:768 / sm:480 / xs:0` → cols `4 / 2 / 1 / 1`.
- `src/features/dashboard/default-layouts.ts` — builds initial positions from dataset profile (KPIs top, charts mid, table bottom).
- `src/features/dashboard/use-persisted-layout.ts` — loads from Dexie on mount, debounces saves at 300 ms.
- RGL CSS bundled from `node_modules` — zero runtime network calls.

### 3. Dexie-backed config persistence
- `src/persistence/config-db.ts` — `ExcelToChatsConfigDB` with `layouts` and `preferences` tables. IndexedDB only (brief §2.5).

### 4. UI store
- `src/store/ui-store.ts` — Zustand store: `theme`, `privacyModalOpen`. `setTheme()` applies attribute + persists to Dexie. Initialized from Dexie on boot with `light` fallback.

### 5. Header components
- `src/components/ThemeSwitcher.tsx` — popover with 4 swatched tiles, keyboard-dismissable.
- `src/components/PrivacyIndicator.tsx` — top-right green lock + "Offline Mode".
- `src/components/PrivacyModal.tsx` — backdrop / Escape / ✕ dismiss.

### 6. Theme-reactive charts
- `src/hooks/useEChartsInstance.ts` — `MutationObserver` on `data-theme` calls `setOption()` with the new palette, preserving chart state (no dispose/recreate).

### 7. App shell integration
- `src/app/App.tsx` — CSS Grid replaced with `DashboardGrid`; header hosts `ThemeSwitcher` + `PrivacyIndicator`.
- `src/app/main.tsx` — synchronous theme init before first render.
- `src/widgets/WidgetContainer.tsx` — drag-handle affordance.

---

## Gate checks

| Check | Result |
|---|---|
| `tsc --noEmit` | 0 errors |
| `vitest run` | 10 / 10 passed |
| `eslint .` | 0 errors |
| `npm run build` | ok (pre-existing chunk-size advisory only) |

---

## Success criteria (brief §5, Phase 5)

| Criterion | Status |
|---|---|
| 4 themes, instant switch, no re-render | ✅ CSS-variable-only, `MutationObserver` updates chart palettes |
| Drag / resize widgets | ✅ RGL responsive layout |
| Layout persists after reload | ✅ Dexie `layouts` table, 300 ms debounce |
| Responsive mobile / tablet / desktop | ✅ 4 breakpoints |
| Privacy indicator + modal | ✅ top-right lock, click opens modal |

Manual verification in-browser is still recommended before merge — `npm run dev` to exercise drag/resize/theme swap/reload round-trip.

---

## Commits on this branch

```
e1a105f feat(app): wire grid layout, theme switcher, privacy indicator
5fab4e8 feat(charts): theme-reactive ECharts palette via MutationObserver
a606c53 feat(components): theme switcher and privacy indicator
cc9db2e feat(dashboard): responsive grid layout with persisted positions
4d77aa5 feat(store): ui-store for theme and privacy modal state
9cb248c feat(persistence): Dexie config DB for layouts and preferences
6233ef1 feat(themes): four-theme token system with ECharts palettes
5f45acb chore(eslint): allow DOM globals used by Phase 5 components
1ba0c0a build(deps): add react-grid-layout and dexie
2185f54 docs: phase 05 plan
```

---

## Follow-ups / notes

- Phase 6 scope already decided (see DECISIONS.md D-009): column type override + value grouping alongside the existing Smart Features work.
- No changes required to the query worker or filter logic this phase.
