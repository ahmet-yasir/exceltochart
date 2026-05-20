# Phase 11 — UI Refresh Report

**Branch:** `phase/11-ui-refresh` (off `master` @ `399a207`)
**Status:** ✅ Shipped on branch, awaiting `proceed` to merge + tag
**Commits:** 21 (`ac5d934` → `8ad52d9`)
**Date:** 2026-05-18 → 2026-05-20

## Summary

Reimplemented the dashboard shell to match the interactive-prototype
architecture from `design_handoff_dashboard_ui_refresh/`. Sidebar
becomes a 64px nav rail + 240px sub-panel; widget settings move into
a 248px right-side panel; mode toggle and dashboard name live in a
new 48px top bar. Sub-panel and right panel are mutually exclusive
via the ui-store. Widget Ekle and Filtre Ayarları modals collapse
into their sub-panels; other modals (Column Settings, Value
Groupings, Column Match Check, Import Review, Privacy) keep their
modal shells per the user's multi-button vs single-button rule.

User direction explicitly extended the original handoff scope (which
only allowed sidebar + top bar UI changes) to permit `useUiStore`
refactor, widget-area visual touches, and modal→panel conversions.

## Commits by Sub-Phase

### Sub-Phase 1 — Foundation (3 commits)
- `8ff8e8d` — token expansion: text-/space-/weight-/radius-full, layout
  shell tokens (rail-width 64, subpanel-width 240, right-panel-width 248,
  top-bar-height 48), --color-warning + --color-active for all themes
- `cc98011` — useUiStore: NavId type, activeNav, widgetSettingsTarget
  with mutual exclusion
- `738873a` — drop sidebarOpen / hamburger / slide-in (transitional)

### Sub-Phase 2 — Sidebar (7 commits)
- `5feb59e` — replace single-panel shell with rail + sub-panel; subPanels
  slot prop on Sidebar; ModeToggle temporarily removed
- `6650c00` — Veri sub-panel: upload primary CTA + active-dataset strip
- `6390fed` — Widget Ekle: QueryBuilderModal → QueryBuilderForm inline
- `6bd9a9b` — Filtre Ayarları: ManagePinnedFiltersModal → form inline;
  ManagePinnedFiltersButton.tsx deleted
- `159821f` — Veri Ayarları: secondary card style for ColumnSettings +
  ValueGroupings buttons; modals untouched
- `f4fbee3` — Pano: 5 buttons (save/load/excel/pdf/column-match) under
  the same secondary card style
- `5177737` — Görünüm: inline 4-button theme list + dropdown language

### Sub-Phase 3 — Top Bar (3 commits)
- `389dc26` — 48px top bar with DashboardNameInput + ModeToggle (combined
  3.1+3.2+3.3); brand <h1> removed
- `c8894e2` — compare banner redesigned as two-column VS card
- `8b9d2e1` — filter chips + clear-all under the accent-themed palette

### Sub-Phase 4 — Right Panel (1 commit)
- `965e09e` — WidgetSettingsModal → WidgetSettingsForm +
  WidgetSettingsRightPanel; Widget.tsx no longer mounts modal;
  App.tsx mounts the panel globally based on widgetSettingsTarget

### Sub-Phase 5 — Widget Polish (1 commit)
- `4887af4` — WidgetContainer title bar density (px-2.5/py-1.5, 13×13
  drag/settings, 10×10 remove, 11px note footer)

### Sub-Phase 6 — Manual review fixes (5 commits)
- `a01f180` — rail labels wrap to 2 lines; dashboard zone gaps unified
  to 12px; canvas padding shrinks from px-14 to px-5
- `9e519c6` — DashboardNameInput pencil affordance; noteExtraRows
  guarantees +1 row for any note (fixes pie chart layout break and KPI
  note placement)
- `6185b82` — compare banner trims granularity pill + date column note
- `8ad52d9` — dashboard name explicit edit toggle (read → click pencil →
  edit + save)

## Architecture changes

### ui-store
Removed `sidebarOpen`, `setSidebarOpen`, `toggleSidebar` (rail is
always rendered). Added:
- `activeNav: NavId | null` — which sub-panel is open
- `widgetSettingsTarget: string | null` — which widget's settings panel is open
- Mutual exclusion: opening one closes the other

SidebarModalKey shrunk from 6 to 4 keys (removed query-builder and
pinned-filters since their modals were inlined into sub-panels).

### Layout (App.tsx)
- `flex h-screen overflow-hidden` container
- `<Sidebar subPanels={...} />` on the left (rail + optional sub-panel)
- `<main>` with `flex flex-col`: 48px top bar + scrollable canvas
- `<WidgetSettingsRightPanel>` mounted conditionally on the right

### Modal → inline conversions
- `QueryBuilderModal` → `QueryBuilderForm` (sub-panel)
- `ManagePinnedFiltersModal` → `ManagePinnedFiltersForm` (sub-panel)
- `WidgetSettingsModal` → `WidgetSettingsForm` + `WidgetSettingsRightPanel`
  (right panel)

### Modals preserved
- `ColumnSettingsModal`, `ValueGroupingsModal`, `ImportReviewModal`,
  `PrivacyModal` — sub-panels just expose buttons that open these.

## i18n keys added

- `sidebar.rail`, `sidebar.nav.{data,widget,filter,dataconf,dashboard,appearance}`
- `sidebar.data.rowCountLine`
- `topBar.dashboard`
- `theme.label`
- `dashboardName.edit`

i18n keys orphaned but not removed:
- `sidebar.open`, `sidebar.close` (hamburger gone)
- `sidebar.section.*` (SidebarSection component removed)
- `mode.label` (still used by ModeToggle aria-label — kept)

## Files touched

Major:
- `src/components/Sidebar.tsx` — rewritten as rail + sub-panel shell
- `src/components/ModeToggle.tsx` — segmented top-bar variant
- `src/components/ThemeSwitcher.tsx` — inline 4-button list
- `src/components/LanguageSwitcher.tsx` — bare select
- `src/app/App.tsx` — flex layout shell, top bar, sub-panels, right panel
- `src/store/ui-store.ts` — NavId, activeNav, widgetSettingsTarget
- `src/themes/tokens.css` — semantic token expansion
- `src/features/query-builder/QueryBuilderModal.tsx` — QueryBuilderForm
- `src/features/query-builder/WidgetSettingsModal.tsx` — Form + RightPanel
- `src/features/filters/pinned/ManagePinnedFiltersModal.tsx` — Form
- `src/features/dashboard/Widget.tsx` — drops local settings state
- `src/features/dashboard/DashboardGrid.tsx` — unified gaps; noteExtraRows fix

Sidebar buttons restyled (card pattern):
- `src/features/upload/UploadButton.tsx` (primary)
- `src/features/column-settings/ColumnSettingsButton.tsx`
- `src/features/column-settings/ColumnMatchCheckButton.tsx`
- `src/features/value-groupings/ValueGroupingsButton.tsx`
- `src/features/save-load/SaveLoadButtons.tsx`
- `src/features/export/ExcelExportButton.tsx` (sidebar variant)
- `src/features/export/DashboardPdfButton.tsx`

Other polish:
- `src/widgets/WidgetContainer.tsx` — title bar density
- `src/features/filters/FilterBar.tsx` + `FilterChip.tsx` — accent palette
- `src/features/compare/CompareEmptyHint.tsx` — drop --color-warning fallback

Deleted:
- `src/features/filters/pinned/ManagePinnedFiltersButton.tsx` — obsolete

## Gate at tip (`8ad52d9`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **273 / 273** (no new tests added; existing all green)
- `eslint`: 0 errors
- Manual visual review in 4 themes: confirmed by the user

## Open questions / known follow-ups

None at phase close. The user explicitly confirmed "şuan gördüğüm
değiştirmek istediğim başka bir hata yok devam edebilirsin" before
the report was written.

Items that could be addressed in a future polish phase if the user
requests:
- DataTable header/cell styling could adopt the prototype's uppercase
  muted column captions + zebra striping.
- Modal shells (column-settings, value-groupings, import-review,
  privacy) still use the original generic backdrop+dialog visuals.
  The handoff's `preview/components-modal.html` standard wasn't
  applied since the user's directive only mentioned restyling the
  sidebar + top bar + widgets (the modals stayed in their current
  shape).
- ReloadButton's bordered pill stands out from the icon-only settings
  and remove buttons in the title bar. Intentional today; could be
  unified later.

## Next concrete action

**Awaiting `proceed`** to merge:

1. `git checkout master && git merge --no-ff phase/11-ui-refresh`
2. `git tag phase-11-complete`
