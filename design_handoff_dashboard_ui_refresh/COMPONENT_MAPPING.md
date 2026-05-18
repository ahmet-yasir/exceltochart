# Component Mapping — Tasarım → Kaynak Kodu

Bu tablo, tasarım dosyalarındaki her parçanın `exceltochats-v1/src/` içindeki
hangi dosyaya karşılık geldiğini gösterir. **Sadece bu eşleştirilen dosyalardaki
JSX markup ve className/style katmanı** değiştirilebilir.

---

## Genel Şablon

| Tasarım Referansı | Mevcut Kaynak Dosya | Değişiklik Kapsamı |
|---|---|---|
| `design_files/colors_and_type.css` | `src/themes/tokens.css` | **Yalnızca eksik tokenları ekle.** Mevcut renkler değişmez; tasarım sistemiyle eşleşiyor. Yeni eklenecekler: `--text-*`, `--space-*`, `--weight-*`, `--radius-*`, `--transition-*`. |
| `design_files/assets/icons.svg` | bileşenlerdeki inline SVG'ler | Path geometrilerini karşılaştır; tasarımdaki path daha temiz/doğruysa onu kullan. Stroke kuralı: `strokeWidth=2 strokeLinecap=round strokeLinejoin=round currentColor`. |

---

## Sidebar & Navigasyon

| Tasarım | Kaynak | Notlar |
|---|---|---|
| `ui_kits/app/Sidebar.jsx` + `preview/components-sidebar.html` | `src/components/Sidebar.tsx` | 280px panel, slide-in/out, header + section divider + footer. `useUiStore` çağrılarına dokunma. |
| Sidebar section başlığı (11px uppercase tracking-wide) | `src/components/Sidebar.tsx` içindeki child JSX | Section başlıkları için `text-[11px] uppercase tracking-wide font-semibold` kalıbını koru. |
| Theme switcher dropdown | `src/components/ThemeSwitcher.tsx` + `preview/components-theme-switcher.html` | Dropdown shadow: `0 4px 12px var(--color-shadow)`. |
| Language switcher | `src/components/LanguageSwitcher.tsx` | Segmented control görünümü — `preview/components-inputs.html` içindeki örnek. |
| Mode toggle (Normal/Compare) | `src/components/ModeToggle.tsx` + `preview/components-theme-switcher.html` | Segmented; aktif: accent dolgu, beyaz metin. |
| Storage quota paneli | `src/components/StorageQuotaPanel.tsx` | Görsel hâli sidebar footer'ında — bkz. `preview/components-sidebar.html` alt kısmı. |
| Privacy indicator | `src/components/PrivacyIndicator.tsx` | 24×24 lock ikonu — `preview/components-icons.html` |
| Privacy modal | `src/components/PrivacyModal.tsx` | `preview/components-modal.html` standardı |
| Dev panel | `src/components/DevPanel.tsx` | Sadece dev modunda; tasarım dışı, görsel tutarlılık yeterli |

---

## Widget'lar

| Tasarım | Kaynak | Notlar |
|---|---|---|
| `ui_kits/app/WidgetContainer.jsx` + `preview/components-widget-container.html` | `src/widgets/WidgetContainer.tsx` | Title bar (px-3 py-2 surface), drag handle (14×14 6-dot grid), settings (14×14 sliders), remove (12×12 ×). Error boundary class component imzasına dokunma. |
| `ui_kits/app/KpiCard.jsx` + `preview/components-kpi-card.html` | `src/widgets/KpiCard.tsx` | KPI value: `text-3xl font-bold tabular-nums`. Compare delta variant'ında yukarı/aşağı ok + accent renk. |
| `preview/components-widget-container.html` (loading + error states) | `src/widgets/ReloadButton.tsx` | Reload buton görseli |
| Mock chart placeholders | `src/widgets/BarChart.tsx`, `LineChart.tsx`, `PieChart.tsx` | ECharts kodu **dokunulmaz**. Sadece sarmal div'in className/style'ı (border, surface, başlık) güncellenir. Renk paletini ECharts'a geçirme kodu zaten tokenlar üzerinden gidiyor; onu koru. |
| `src/widgets/CompareTableWidget.tsx` | aynı | Table satır border'ları, başlık çubuğu görselleri |
| Data table | `src/widgets/DataTable.tsx` + `src/components/BasicTable.tsx` | Tablo hücreleri, sticky header, hover satırı. `@tanstack/react-table` mantığı korunur. |

---

## Filter Bar

| Tasarım | Kaynak | Notlar |
|---|---|---|
| `ui_kits/app/FilterBar.jsx` + `preview/components-filter-chips.html` | `src/features/filters/FilterBar.tsx` | Pinned slot + active chip görsel sistemi |
| Filter chip | `src/features/filters/FilterChip.tsx` | Radius `--radius-sm`, küçük × butonu, accent-subtle background |
| Compare banner | tasarımda `preview/components-filter-chips.html` alt örneği | `src/features/compare/CompareConfigPanel.tsx` görsel sarmal — `border: 1px solid var(--color-accent)` |
| Compare empty hint | `src/features/compare/CompareEmptyHint.tsx` | Placeholder dashed border + muted text |
| Pinned filter slot | `src/features/filters/pinned/*` | Dropdown + dropdown menu shadow tutarlı kalmalı |

---

## Modaller

Tüm modaller `preview/components-modal.html` görsel standardını izler:
backdrop `rgba(0,0,0,0.4)`, kart `rounded-lg`, header `border-b px-4 py-3`,
footer `border-t px-4 py-3` (sağa hizalı butonlar).

| Tasarım | Kaynak | Notlar |
|---|---|---|
| `ui_kits/app/Modals.jsx` (Query Builder) | `src/features/query-builder/QueryBuilderModal.tsx` | "Add metric" ghost button → `border: 1px dashed var(--color-accent)` |
| Query builder ayar paneli | `src/features/query-builder/WidgetSettingsModal.tsx` | Aynı modal sistemini paylaşır |
| Column settings | `src/features/column-settings/ColumnSettingsModal.tsx` | Tablo-içi modal, sticky header |
| Column settings butonu | `src/features/column-settings/ColumnSettingsButton.tsx` | İkon butonu, hover opacity |
| Value groupings modal | `src/features/value-groupings/ValueGroupingsModal.tsx` | İçinde `MapEditor` ve `BinEditor` — bunların form alanları `preview/components-inputs.html` kalıbını izler |
| Value groupings butonu | `src/features/value-groupings/ValueGroupingsButton.tsx` | |
| Import review | `src/features/save-load/ImportReviewModal.tsx` | Liste görünümü; satır border `--color-border` |
| Save/Load butonları | `src/features/save-load/SaveLoadButtons.tsx` | Sidebar içinde — `preview/components-buttons.html` |

---

## Upload & Export

| Tasarım | Kaynak | Notlar |
|---|---|---|
| Upload button | `src/features/upload/UploadButton.tsx` | Sidebar ana CTA — primary button stili |
| Upload drop zone (empty state) | `src/features/upload/UploadDropZone.tsx` | Dashed border, muted metin, ana canvas'ta merkez konum |
| Chart export | `src/features/export/ChartExportButton.tsx` | İkon butonu, widget title bar içine yerleşir |
| Excel export | `src/features/export/ExcelExportButton.tsx` | Aynı |
| PDF export | `src/features/export/DashboardPdfButton.tsx` | Toolbar konumlu, primary button |

---

## Layout & Dashboard Grid

| Tasarım | Kaynak | Notlar |
|---|---|---|
| `ui_kits/app/Dashboard.jsx` + `ui_kits/app/index.html` | `src/features/dashboard/DashboardGrid.tsx` | RGL props'una **dokunma** (rowHeight 60/80, margin değerleri korunur). Sadece sarmal stil (background, surface, gap) güncellenir. |
| Widget shell | `src/features/dashboard/Widget.tsx` | `WidgetContainer` ile entegre olur |
| Ana app shell | `ui_kits/app/index.html` | `src/app/App.tsx` — sidebar + main canvas + filter bar + grid kompozisyonu |

---

## Tipografi & Genel Stil Dosyaları

| Tasarım | Kaynak | Notlar |
|---|---|---|
| `preview/typography.html` | `src/app/index.css` | Global type kuralları; sadece tokenlardan tüketim. Yeni hardcoded font/size yok. |
| `preview/spacing-tokens.html` | `src/themes/tokens.css` + `tailwind.config.js` | Spacing ölçeği. Tailwind config değişmemeli; tokenlar yardımcı CSS değişkeni olarak eklenir. |
| `preview/components-buttons.html` | yok (yardımcı) | Buton stilleri tekil dosyada değil — her butonda uygulanır. İsterseniz `src/components/` altına küçük bir `Button.tsx` çıkarmak için **kullanıcıya sorun**, otomatik refactor yapmayın. |

---

## Dokunulmayacak Dosyalar (Stop List)

Aşağıdakiler **tasarım handoff'unun kapsamı dışında** — değiştirmek için
kullanıcıdan açık onay gerek:

```
src/store/**           ← Zustand store'ları
src/engine/**          ← QuerySpec hash, query worker glue
src/workers/**         ← DuckDB worker
src/persistence/**     ← IndexedDB/OPFS dexie tabloları
src/lib/**             ← Yardımcı fonksiyonlar
src/i18n/**            ← (yalnızca yeni *string* eklenir; key yapısı/altyapı değişmez)
src/hooks/**           ← (sadece tüketim; yeni hook yazma)
src/types/**           ← Tip tanımları
src/features/dashboard/use-persisted-layout.ts
src/features/dashboard/default-layouts.ts
src/features/compare/pivot.ts
src/features/compare/format-period.ts
src/features/save-load/{apply,column-match,export-config,import-config}.ts
src/features/export/chart-registry.ts
src/widgets/chart-axis-config.ts
tests/**               ← Testler değişmez; yalnızca geçmeleri gerekir
```

Bu listedeki bir dosyaya görsel iyileştirme için bile **dokunma**.
