# exceltocharts Design System

> Privacy-first, browser-only Business Intelligence dashboard. Users upload Excel/CSV files and build interactive dashboards with zero code. Everything runs client-side — no backend, no cloud, no telemetry.

---

## Sources

| Source | Path / URL |
|---|---|
| Codebase (read-only) | `exceltochats-v1/` (mounted via File System Access API) |
| UI Mockup | `uploads/UI mockup.png` |

---

## Product Overview

**exceltocharts** (stylized lowercase) is a single-page web app that turns Excel/CSV files into interactive BI dashboards without any server. The target user is an analyst who wants Tableau-like power without uploading sensitive data to a SaaS platform.

### Core surface: Dashboard App

The only product surface is the dashboard app itself. It has:

- **Collapsible left sidebar (280px)** — data upload, widget management, filter settings, data settings, dashboard save/load, appearance (theme + language), storage quota
- **Main canvas** — filter bar at top, then KPI zone, compare-table zone, chart zone, data preview table at bottom
- **Modals** — Query Builder (add widget), Column Settings, Value Groupings, Privacy modal, Import Review
- **4 themes** — Light, Dark, Minimal, Colorful (CSS variable switching, instant, no re-render)
- **2 languages** — Turkish (primary) and English

### Key concepts

| Concept | Description |
|---|---|
| Dataset | An uploaded CSV/XLSX file, stored in DuckDB-WASM (OPFS) |
| Widget | A KPI card, bar/line/pie chart, or comparison table — each backed by a QuerySpec |
| QuerySpec | A hashable JSON spec (groupBy, metrics, filters) sent to the DuckDB worker |
| Normal mode | Standard single-period dashboard |
| Compare mode | A vs B period comparison, with delta KPIs and side-by-side bar/line charts |
| Pinned filters | Column-level filter slots always visible in the filter bar |
| Value groupings | Categorical synonym mapping + numeric bucketing applied at query time |

---

## CONTENT FUNDAMENTALS

### Tone & voice

- **Bilingual**: UI ships with Turkish (`tr`) as the primary locale and English (`en`). Turkish is the cultural default; product name stays English.
- **Terse and functional**: Labels are short — "Veri", "Widget", "Pano", "Grupla". No marketing fluff.
- **Lowercase brand name**: Always `exceltocharts` — never capitalised, never spaced.
- **Direct second-person**: The app addresses the user as "siz" (implied in verbs). English copy uses "you" sparingly; mostly imperative ("Upload CSV or XLSX", "Add widget").
- **No emoji**: Zero emoji in UI copy. Iconography is inline SVG only.
- **Error messages are honest**: "This widget failed to load." / "Storage is full — uploads disabled." No softening language.
- **Action labels are verbs**: "Uygula", "Kaydet", "Kaldır", "Yeniden dene" — not noun phrases.
- **Numbers use locale formatting**: `toLocaleString()` — Turkish decimal/thousand separators when `tr` is active.

### Example strings (Turkish / English)

| Context | Turkish | English |
|---|---|---|
| Upload button | CSV veya XLSX yükle | Upload CSV or XLSX |
| Widget add | Widget Ekle | Add widget |
| Loading | Yükleniyor… | Loading… |
| Empty state | Başlamak için sol panelden bir CSV veya XLSX dosyası yükleyin. | Upload a CSV or XLSX file from the left panel to get started. |
| Clear all | Tüm verileri temizle | Clear all data |
| Privacy | Offline Mode | Offline Mode |

---

## VISUAL FOUNDATIONS

### Color system

4 themes driven entirely by CSS custom properties on `[data-theme]`:

| Token | Light | Dark | Minimal | Colorful |
|---|---|---|---|---|
| `--color-bg` | `#ffffff` | `#0f172a` | `#fafafa` | `#fdf4ff` |
| `--color-fg` | `#0f172a` | `#f1f5f9` | `#18181b` | `#1e1b4b` |
| `--color-muted` | `#64748b` | `#94a3b8` | `#a1a1aa` | `#7c3aed` |
| `--color-accent` | `#2563eb` | `#3b82f6` | `#18181b` | `#c026d3` |
| `--color-accent-subtle` | `#dbeafe` | `#1e3a5f` | `#e4e4e7` | `#f5d0fe` |
| `--color-border` | `#e2e8f0` | `#1e293b` | `#e4e4e7` | `#e9d5ff` |
| `--color-surface` | `#f8fafc` | `#1e293b` | `#f4f4f5` | `#faf5ff` |
| `--color-card` | `#ffffff` | `#1e293b` | `#ffffff` | `#ffffff` |
| `--color-hover` | `#f1f5f9` | `#334155` | `#e4e4e7` | `#f3e8ff` |
| `--color-danger` | `#dc2626` | `#ef4444` | `#b91c1c` | `#e11d48` |
| `--color-success` | `#16a34a` | `#22c55e` | `#15803d` | `#059669` |

### Chart palettes (6 colors per theme)

- **Light**: blue, violet, green, amber, red, cyan
- **Dark**: lighter variants of same hues
- **Minimal**: zinc grays (monochromatic)
- **Colorful**: fuchsia, violet, blue, green, rose, orange

### Typography

- **Sans-serif**: `ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial` — system stack, no custom webfonts
- **Mono**: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New'` — system mono stack
- No custom webfonts are loaded (hard constraint: zero runtime network calls)
- Font scale: Tailwind defaults. Key sizes: `text-[11px]` (sidebar section labels), `text-xs/text-sm` (UI), `text-base` (headings), `text-3xl font-bold` (KPI numbers)
- Section labels: `11px, uppercase, tracking-wide, font-semibold, muted color`
- Widget titles: `text-sm font-medium`
- KPI value: `text-3xl font-bold tabular-nums`

### Spacing & layout

- Sidebar: fixed 280px, `transition: transform 0.25s ease` slide in/out
- Main canvas: `px-6 py-4 sm:px-10 lg:px-14`, shifts `ml-[280px]` when sidebar open
- Widget grid: KPI zone (`rowHeight: 60`, `margin: [12,8]`), Chart zone (`rowHeight: 80`, `margin: [6,6]`)
- Gap between sections: `gap-3` to `gap-10`
- Sidebar section gap: `gap-2` within sections, `border-t` dividers between

### Radii

| Token | Value | Usage |
|---|---|---|
| `--radius-sm` | `4px` | Chips, small buttons |
| `--radius-md` | `8px` | Cards, modals, dropdowns |
| `--radius-lg` | `12px` | Large panels |

### Shadows

- Sidebar: `shadow-xl`
- Dropdown menus: `box-shadow: 0 4px 12px var(--color-shadow)` where shadow is `rgba(15,23,42,0.08)` (light) or `rgba(0,0,0,0.4)` (dark)
- Widgets: no shadow — border only (`1px solid var(--color-border)`)
- Modals backdrop: `rgba(0,0,0,0.4)`

### Backgrounds & surfaces

- **No gradients** anywhere in the UI
- **No images** — purely code-rendered
- **No textures or patterns**
- Surface (`--color-surface`) is a slightly off-white/off-dark used for sidebar header, widget title bars, filter bar backgrounds
- Card (`--color-card`) = pure white/dark for widget bodies

### Animation & transitions

- **Colors only**: `color 0.15s, background-color 0.15s, border-color 0.15s` — defined in `--transition-colors`
- **Sidebar slide**: `transform 0.25s ease`
- **No bounce, no spring, no keyframe animations** except the loading spinner (CSS `spin` keyframe, `0.8s linear infinite`)
- **Hover states**: `hover:opacity-80` or `hover:opacity-90` — always opacity reduction, never color change
- **Press states**: no shrink — just `disabled:opacity-50`
- **Grid drag**: RGL transition disabled (`transition: none !important`) for snappiness; placeholder gets `transition: all 100ms ease`

### Borders

- All borders: `1px solid var(--color-border)` — no 2px, no colored borders
- Exception: `border: 1px dashed var(--color-accent)` for "Add widget" and "Add metric" ghost buttons
- Compare mode banner: `border: 1px solid var(--color-accent)`

### Interactive states

| State | Pattern |
|---|---|
| Hover | `hover:opacity-80` or `hover:opacity-90` |
| Active/selected | `background: var(--color-accent)`, `color: white` |
| Disabled | `disabled:opacity-50` |
| Focus | System default + `sr-only focus:not-sr-only` skip link |
| Drag handle | `cursor: grab`, `:active { cursor: grabbing }` |

### Cards / Widgets

- `rounded-lg` (8px) border, `1px solid var(--color-border)`
- Background: `var(--color-bg)` (widget body), `var(--color-surface)` (title bar + footer)
- Title bar: `px-3 py-2`, `text-sm font-medium`, separator `border-b`
- Drag handle: 6-dot grid icon in muted color
- Settings button: sliders/adjustments icon (14×14)
- Remove button: ×, 12×12

### Color vibe of imagery

No imagery in this product — pure data visualization. Charts use the defined palette per theme.

---

## ICONOGRAPHY

**Approach**: All icons are inline SVGs drawn directly in JSX. No icon font, no icon sprite, no PNG icons, no external CDN. This is a hard project constraint (zero network calls).

**Icon style**: Stroke-based, 2px `strokeWidth`, `strokeLinecap="round"`, `strokeLinejoin="round"`. Simple geometric shapes. Colors always use `currentColor`.

**Sizes**: 12×12 (close/remove), 14×14 (action buttons, drag handle), 16×16 (settings), 18×18 (hamburger), 24×24 (privacy lock)

**Common icons in use**:

| Icon | Usage | Size |
|---|---|---|
| Hamburger (3 lines) | Open sidebar | 18×18 |
| × (two diagonals) | Close sidebar, close modal, remove widget | 12–14×14 |
| 6-dot grid | Drag handle | 14×14 |
| Sliders/adjustments (3 horizontal lines + circles) | Widget settings | 14×14 |
| Checkmark path | Selected state in dropdowns | 14×14 |
| Chevron down | Dropdown toggle | 12×12 |
| Lock (rect + arch) | Privacy indicator | 24×24 |

---

## File Index

```
README.md                          ← This file (full design documentation)
SKILL.md                           ← Agent skill definition for Claude Code
colors_and_type.css                ← All CSS custom properties: colors, type, spacing, 4 themes

assets/
  icons.svg                        ← SVG sprite of all inline icons used in the app

preview/                           ← Design System card previews (registered in Design System tab)
  colors-light.html                Colors / Light theme palette
  colors-dark.html                 Colors / Dark theme palette
  colors-minimal.html              Colors / Minimal (zinc) theme palette
  colors-colorful.html             Colors / Colorful (fuchsia) theme palette
  colors-chart-palettes.html       Colors / 6-color chart palette for each theme
  typography.html                  Type / Full type scale specimen
  spacing-tokens.html              Spacing / Scale, radii, shadow system
  components-buttons.html          Components / All button variants
  components-inputs.html           Components / Text inputs, selects, segmented controls
  components-widget-container.html Components / Widget wrapper (normal, loading, error, note)
  components-kpi-card.html         Components / KPI card (normal + compare delta states)
  components-filter-chips.html     Components / Pinned filter bar, filter chips, compare banner
  components-sidebar.html          Components / Collapsible sidebar with all sections
  components-modal.html            Components / Query Builder modal
  components-theme-switcher.html   Components / Theme dropdown + mode toggle
  components-icons.html            Brand / Full inline SVG icon set

ui_kits/
  app/
    README.md                      UI kit documentation
    index.html                     ← MAIN: Full interactive dashboard prototype
    Sidebar.jsx                    Collapsible sidebar + SidebarSection + SidebarDivider
    WidgetContainer.jsx            Generic widget wrapper (title bar, loading, error, note)
    KpiCard.jsx                    KPI metric widget (normal + compare delta)
    FilterBar.jsx                  Pinned filter slots + active filter chips
    Dashboard.jsx                  Mock chart widgets + data table preview
    Modals.jsx                     Query Builder modal + Privacy modal
```
