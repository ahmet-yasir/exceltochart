# Phase 11 — UI Refresh (Interactive Prototype Architecture)

**Branch:** `phase/11-ui-refresh` (off `master` @ `399a207`)
**Scope source:** `design_handoff_dashboard_ui_refresh/` — özellikle
`design_files/ui_kits/app/index.html` (interaktif prototip)
**Phase opened:** 2026-05-18
**M1 kararı:** B (tam interaktif prototip mimarisi)

---

## Hedef

`design_handoff_dashboard_ui_refresh/design_files/ui_kits/app/index.html`
interaktif prototipindeki sidebar + üst bar + sağ panel mimarisini mevcut
React kod tabanına uygulamak. İş mantığı (store, engine, worker, persistence)
korunur; UI katmanı tamamen yeniden yapılır.

---

## Kullanıcı direktifleri (özet — 2026-05-18)

1. **Sidebar yapısı:** 64px sabit ikon rayı (her zaman görünür) + 240px açılır
   alt-panel. Mevcut tek-panel 280px yapısı tamamen değişir.
2. **Alt-panel kuralı:**
   - **Tek-butonlu menüler** (Widget Ekle, Filtre Ayarları): modal kalkar,
     içeriği sub-panel'e taşınır.
   - **Çok-butonlu menüler** (Pano, Veri Ayarları): sub-panel sadece butonları
     gösterir; butonlar mevcut modal'ları aynen açar.
3. **Widget ayarları sağ panele:** `WidgetSettingsModal` (modal) → `RightPanel`
   (sağdan açılır 248px). Widget üzerindeki ayar butonu artık sağ paneli açar.
4. **Üst bar:** Dashboard adı + Normal/Compare mod toggle aynen prototipteki gibi
   üst bara taşınır. **Mod toggle sidebar'dan tamamen kalkar.**
5. **Grafik alanı:** Yapısal olarak aynen kalır; sadece tasarım bütünlüğü için
   ufak görsel rötuşlar (border, surface, title bar, drag handle ikonları)
   yapılabilir.
6. **Sıralama:** sidebar → top bar → right panel → widget alanı rötuşları →
   tasarım bütünlüğü pasajı (en son) → kullanıcı kontrol turu.

### Spesifik kararlar (AskUserQuestion turundan)

- **ColumnMatchCheckButton:** Pano sub-panelinde kalır.
- **Depolama nav item:** Eklenmez (mevcut durum korunur, `StorageQuotaPanel.tsx`
  unmounted kalır).
- **Veri sub-paneli içeriği:** Upload butonu + aktif dataset adı/satır sayısı
  şeridi. Dataset switch UI'ı yok.
- **Görünüm sub-paneli:** Karma — tema 4-buton dikey liste, dil dropdown.

---

## Nav Items (final liste — 6 + Privacy)

| # | ID | Nav label (TR) | İçerik tipi | Mevcut modal/buton |
|---|---|---|---|---|
| 1 | `data` | Veri | İçerik (single → integrated) | `UploadButton` + aktif dataset şeridi |
| 2 | `widget` | Widget Ekle | İçerik (single → integrated) | `QueryBuilderModal` içeriği inline |
| 3 | `filter` | Filtre Ayarları | İçerik (single → integrated) | `ManagePinnedFilters` modal içeriği inline |
| 4 | `dataconf` | Veri Ayarları | Buton listesi (multi → preserve modals) | `ColumnSettingsButton` + `ValueGroupingsButton` (modaller aynen açılır) |
| 5 | `dashboard` | Pano | Buton listesi (multi → preserve modals) | `SaveLoadButtons` (2 buton) + `ExcelExportButton` + `DashboardPdfButton` + `ColumnMatchCheckButton` |
| 6 | `appearance` | Görünüm | İçerik (composite) | Tema (4-buton inline) + Dil (dropdown) |
| — | `privacy` | (rayın altında) | İkon + modal | `PrivacyIndicator` ikonu → `PrivacyModal` |

> **Mod** section ve **Depolama** sidebar'da yok.

---

## Mimari değişiklikler (kapsam genişlemesi)

Handoff README'sinin "store'a dokunma" kuralı bu mimari için **mecburen
geçersiz olur**. Aşağıdaki değişiklikler yapılacak ve `docs/DECISIONS.md`'de
not edilecek:

### `src/store/ui-store.ts`
- `sidebarOpen: boolean` **kaldırılır** (rail her zaman görünür).
- `toggleSidebar()` **kaldırılır**.
- `activeNav: NavId | null` **eklenir** (hangi sub-panel açık).
- `setActiveNav(id: NavId | null)` **eklenir**.
- `widgetSettingsTarget: string | null` **eklenir** (sağ panel için widget ID).
- `setWidgetSettingsTarget(id: string | null)` **eklenir**.
- `closeAllModals()` zaten var — `activeNav` ve `widgetSettingsTarget` da reset etsin.
- Mutually exclusive: `setActiveNav` çağrısı `widgetSettingsTarget`'ı null'lar;
  `setWidgetSettingsTarget` çağrısı `activeNav`'ı null'lar (prototip davranışı).

### `src/app/App.tsx`
- Layout `flex flex-col` → `flex h-screen` (yatay üç-bölge).
- Skip link, sidebar, sub-panel container, main, right panel kompozisyonu.
- `ml-[280px]` margin kalkar; main `flex-1 min-w-0` olur.
- Hamburger açma butonu kalkar.
- Compare banner ve `CompareConfigPanel` main canvas içinde kalır (üst bara
  taşınmaz — sadece mod toggle ve dashboard adı taşınır).

### Modal → Sub-panel/Right-panel dönüşümleri
- `QueryBuilderModal` (modal sarmalı) → `WidgetAddSubPanel` (sub-panel
  içeriği). Modal sarmalı kaldırılır; iç içeriği (kind seçimi, group by,
  metrics, breakdown UI'ı, başlık) sub-panel kompozisyonunda yaşar.
  **Hooks, props, event handler'lar korunur.**
- `WidgetSettingsModal` (modal sarmalı) → `WidgetSettingsRightPanel`.
  Aynı şekilde modal sarmalı kaldırılır; içerik right panel'e taşınır.
- `ManagePinnedFiltersModal` (varsa modal sarmalı) → sub-panel içeriği.
- **Diğer modaller (`ColumnSettingsModal`, `ValueGroupingsModal`,
  `ImportReviewModal`, `PrivacyModal`) aynen modal olarak kalır.**

---

## Sub-Phase Sırası

### Sub-Phase 1 — Foundation
- **1.0** `tokens.css` genişletme (`--text-*`, `--space-*`, `--weight-*`,
  `--radius-full`, `--color-warning`, `--color-active`, `--sidebar-width`,
  `--transition-sidebar`, `--transition-opacity`).
- **1.1** `useUiStore` refactor (sidebarOpen kaldır, activeNav +
  widgetSettingsTarget ekle, mutual exclusion).
- **1.2** `App.tsx` üst seviye layout iskeleti (flex row: rail | sub-panel |
  main | right-panel slots). Hamburger kaldırılır. **İçerik henüz boş slot.**

### Sub-Phase 2 — Sidebar (rail + sub-panels)
- **2.1** Yeni `Sidebar.tsx`: 64px rail (NAV_ITEMS + Privacy ikonu),
  240px sub-panel container, açıl-kapan davranışı.
- **2.2** Veri sub-paneli (`UploadButton` + aktif dataset şeridi).
- **2.3** Widget Ekle sub-paneli (`QueryBuilderModal` içeriğinin taşınması).
- **2.4** Filtre Ayarları sub-paneli (`ManagePinnedFilters` içeriğinin taşınması).
- **2.5** Veri Ayarları sub-paneli (`ColumnSettingsButton` +
  `ValueGroupingsButton` — sadece butonlar; modaller değişmez).
- **2.6** Pano sub-paneli (`SaveLoadButtons` + Excel/PDF/ColumnMatchCheck —
  sadece butonlar).
- **2.7** Görünüm sub-paneli (tema 4-buton inline + dil dropdown).
- **2.8** Privacy ikonu rayın altı + mevcut `PrivacyModal` (modal kalır).

### Sub-Phase 3 — Top Bar
- **3.1** Üst bar iskeleti: `App.tsx`'e top-bar bölgesi, 48px yükseklik,
  surface arkaplan.
- **3.2** Dashboard adı (`DashboardNameInput` taşınır + stillenir).
- **3.3** `ModeToggle` yeniden stile (segmented, üst bara uygun, ikonlu).
- **3.4** Compare banner re-style (mevcut yerinde, prototipteki tasarımla
  hizalı). `CompareConfigPanel` ve `CompareEmptyHint` re-style.
- **3.5** `FilterBar` + `FilterChip` re-style (pinned slot tasarımı dahil).

### Sub-Phase 4 — Right Panel
- **4.1** `WidgetSettingsRightPanel` (248px, sağdan açılır, mevcut
  `WidgetSettingsModal` içeriğinin taşınması).
- **4.2** `WidgetContainer` settings butonu davranışı: artık
  `useUiStore.setWidgetSettingsTarget(widgetId)` çağırır.

### Sub-Phase 5 — Widget Visual Touches (minor)
- **5.1** `WidgetContainer` border/surface/title bar/drag/settings/remove
  ikonları tasarım sistemiyle hizala.
- **5.2** `KpiCard` tipografi hizalama (`tabular-nums`, font sizes).
- **5.3** `DataTable` başlık/hücre tipografi + sticky header.
- **5.4** `BarChart` / `LineChart` / `PieChart` — ECharts kodu **dokunulmaz**.
  Sadece sarmal div'in className/style'ı (border, surface, başlık).
- **5.5** `CompareTableWidget` satır border/başlık çubuğu hizalama.

### Sub-Phase 6 — Final Consistency Pass
- **6.1** Tüm bileşenlerde hover/focus/transition denetimi (opacity-only,
  no color change).
- **6.2** 4 temada görsel doğrulama (light, dark, minimal, colorful).
- **6.3** Klavye erişim + skip link davranış doğrulama.
- **6.4** i18n: yeni nav label'ları ve sub-panel başlıkları TR + EN.

### Sub-Phase 7 — User Review
- Kullanıcı manuel kontrol, geri bildirim, ek değişiklik tur(lar)ı.

---

## Onay Protokolü

Her batch için aynı döngü:

1. Bileşeni oku → tasarım referansı ile karşılaştır
2. Numaralı diff listesi + yeni dosya iskeleti çıkar (gerekirse)
3. Kullanıcıya sun → **A (uygula) / B (mevcudu koru) / C (karma)** bekle
4. Sadece onaylananları uygula
5. `tsc --noEmit` + `vitest run` + `eslint` yeşil
6. 4 temada manuel görsel doğrulama
7. Sonraki batch'e geç

**Modal → sub-panel/right-panel dönüşümlerinde** ek doğrulama:
- Tüm modal hook'ları, event handler'ları, props imzaları korundu mu?
- Form/draft state'i sub-panel kapatınca temizleniyor mu (modal davranışıyla
  aynı)?
- Klavye odak yönetimi (focus trap modaldan çıktıkça nasıl çalışır?)

---

## Dokunulmayacak alanlar (Stop List)

`src/engine/**`, `src/workers/**`, `src/persistence/**`, `src/lib/**`,
`src/types/**`, `src/hooks/**` (sadece tüketim, yeni hook yok),
`src/features/dashboard/use-persisted-layout.ts`,
`src/features/dashboard/default-layouts.ts`,
`src/features/compare/pivot.ts`, `src/features/compare/format-period.ts`,
`src/features/save-load/{apply,column-match,export-config,import-config}.ts`,
`src/features/export/chart-registry.ts`,
`src/widgets/chart-axis-config.ts`, `tests/**`.

**İzin verilenler:** `useUiStore` (yukarıdaki belirli alanlar), tüm JSX/TSX
className/style/markup katmanları, `tokens.css`, i18n yeni key ekleme.

---

## Gate kriterleri (her batch için)

- ✅ Diff/iskelet listesi sunulmuş, onaylanmış
- ✅ Sadece onaylananlar uygulanmış
- ✅ `tsc --noEmit`: 0 hata
- ✅ `vitest run`: tüm testler geçiyor (267)
- ✅ `eslint`: 0 hata
- ✅ 4 temada manuel görsel doğrulama
- ✅ TR/EN i18n çalışıyor

---

## Faz çıktıları

- `docs/phases/11-plan.md` (bu dosya) — faz açılışında commit (revize)
- Her batch için ayrı diff envanteri (gerekirse `docs/phases/11-batch-NN.md`)
- `docs/DECISIONS.md` — D-031 (useUiStore mimari değişikliği) + D-032
  (modal → sub-panel kararı)
- `docs/phases/11-report.md` — faz kapanışında
- `docs/SESSION_STATE.md` — güncelleme
