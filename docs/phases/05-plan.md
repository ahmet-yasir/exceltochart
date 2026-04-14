# Phase 5 — Layout & Theming · Plan

**Branch:** `phase/05-layout-theming`
**Depends on:** Phase 4 (merged as `phase-04-complete`)

---

## Goals

1. **Draggable/resizable dashboard grid** via `react-grid-layout`
2. **4 themes** — Light, Dark, Minimal, Colorful — driven entirely by CSS custom properties (instant switch, zero React re-render)
3. **Responsive breakpoints** — mobile (1 col), tablet (2 col), desktop (3–4 col)
4. **Privacy indicator** — top-right corner, green lock icon + "Offline Mode" label + clickable detail modal
5. **Layout persistence** — widget positions survive page reload (IndexedDB via Dexie)

---

## New dependencies

| Package | Version | Reason |
|---|---|---|
| `react-grid-layout` | `2.2.3` | Drag/drop/resize grid (brief §3) |
| `dexie` | `4.4.2` | IndexedDB wrapper for config persistence (brief §3) |

Both are in the approved tech stack. No `@types/` needed — RGL 2.x ships its own types, Dexie is TypeScript-native.

---

## File plan

### 1. Themes (`src/themes/`)

#### [MODIFY] `tokens.css`
- Expand `:root` (Light theme) with additional tokens: `--color-card`, `--color-hover`, `--color-shadow`, `--color-accent-subtle`, `--color-chart-*` (6 chart palette colors).
- Add `[data-theme="dark"]`, `[data-theme="minimal"]`, `[data-theme="colorful"]` selector blocks with full variable overrides.
- No JS, no React Context — theme switching is a single `document.documentElement.setAttribute('data-theme', name)`.

#### [NEW] `theme-config.ts`
- `ThemeName` union type: `'light' | 'dark' | 'minimal' | 'colorful'`
- `THEME_META` array: `{ id: ThemeName; label: string; icon: string }` (icon = inline SVG string, no network)
- `applyTheme(name: ThemeName): void` — sets `data-theme` attribute on `<html>`
- ECharts chart palette per theme exported as `CHART_PALETTES`

### 2. Layout grid (`src/features/dashboard/`)

#### [NEW] `DashboardGrid.tsx`
- Wraps `<ResponsiveGridLayout>` from `react-grid-layout`
- Props: `layouts`, `onLayoutChange`
- Breakpoints: `{ lg: 1200, md: 768, sm: 480, xs: 0 }` → cols `{ lg: 4, md: 2, sm: 1, xs: 1 }`
- Children are widget containers keyed by a stable `widgetId`
- Imports RGL's CSS from `/node_modules/react-grid-layout/css/styles.css` (bundled, no CDN)

#### [NEW] `default-layouts.ts`
- Factory function: given a dataset's column profile, returns a default `Layouts` object (KPI cards top row, charts mid, table bottom)
- Used when no persisted layout exists

### 3. Persistence (`src/persistence/`)

#### [NEW] `config-db.ts`
- Dexie database `ExcelToChatsConfigDB`
- Table: `layouts` — `{ datasetId: string; layouts: Layouts; updatedAt: number }`
- Table: `preferences` — `{ key: string; value: string }` (theme preference, etc.)

#### [NEW] `use-persisted-layout.ts`
- Custom hook: load layout from Dexie on mount, debounce-save on `onLayoutChange` (300ms)

### 4. Theme switcher UI (`src/components/`)

#### [NEW] `ThemeSwitcher.tsx`
- Dropdown/popover with 4 theme tiles (color preview swatch + name)
- Reads current theme from Dexie preference, calls `applyTheme()` + persists choice
- Placed in the app header bar

### 5. Privacy indicator (`src/components/`)

#### [NEW] `PrivacyIndicator.tsx`
- Green lock SVG icon + "Offline Mode" text
- On click: opens a small modal explaining data sovereignty
- Fixed position top-right of header

#### [NEW] `PrivacyModal.tsx`
- Simple modal overlay with explanation text
- Close on backdrop click, Escape key, or ✕ button

### 6. Store changes (`src/store/`)

#### [NEW] `ui-store.ts`
- Zustand store for UI-only state: `theme: ThemeName`, `privacyModalOpen: boolean`
- `setTheme(name)` → `applyTheme()` + persist to Dexie
- Initialized from Dexie on app boot (with `'light'` fallback)

### 7. App shell update (`src/app/`)

#### [MODIFY] `App.tsx`
- Replace hardcoded CSS Grid with `<DashboardGrid>`
- Add `<ThemeSwitcher>` and `<PrivacyIndicator>` to header
- Widget set remains the same; each widget gets a stable `key`/`data-grid` prop

#### [MODIFY] `main.tsx`
- Initialize theme from Dexie before first render (synchronous fallback to `'light'`)

### 8. ECharts theme integration (`src/hooks/`)

#### [MODIFY] `useEChartsInstance.ts`
- On theme change (via a `MutationObserver` on `data-theme` attribute), call `echartsInstance.setOption()` with updated color palette — no dispose/recreate needed

---

## Implementation steps

1. Install `react-grid-layout@2.2.3` + `dexie@4.4.2`
2. Expand `tokens.css` with all 4 theme blocks
3. Create `theme-config.ts` + `ui-store.ts`
4. Create `config-db.ts` (Dexie schema)
5. Build `ThemeSwitcher.tsx` + wire into header
6. Build `PrivacyIndicator.tsx` + `PrivacyModal.tsx`
7. Build `DashboardGrid.tsx` + `default-layouts.ts`
8. Build `use-persisted-layout.ts`
9. Rewire `App.tsx` to use grid layout + new header components
10. Update `useEChartsInstance.ts` for theme-reactive palettes
11. Gate checks: `tsc --noEmit`, `vitest`, `eslint`

---

## Success criteria (from brief §5, Phase 5)

| Criterion | How verified |
|---|---|
| Switch themes instantly, no flash/re-render | Manual: toggle all 4 themes, observe instant CSS transition |
| Drag and resize widgets | Manual: rearrange widgets, confirm snapping |
| Layout persists after reload | Manual: rearrange, reload page, confirm positions restored |
| Responsive breakpoints | Manual: resize browser to mobile/tablet/desktop widths |
| Privacy indicator visible and clickable | Manual: verify lock icon top-right, click opens modal |
