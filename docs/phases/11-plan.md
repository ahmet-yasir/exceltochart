# Phase 11 — UI Refresh (Sidebar + Top Bar)

**Branch:** `phase/11-ui-refresh` (off `master` @ `399a207`)
**Scope source:** `design_handoff_dashboard_ui_refresh/README.md` (committed in `fe52074`)
**Phase opened:** 2026-05-18

---

## Hedef

Mevcut işlevselliği değiştirmeden, sadece **Sidebar** ve **Üst Bar (Mod + Filter)**
alanlarının görsel katmanını `design_handoff_dashboard_ui_refresh/` paketindeki
tasarım sistemine yaklaştırmak.

## Kapsam (handoff README'sinin kelimesi kelimesine)

### Dokunulacak alanlar

**Alt-faz 1 — Sol Sidebar:**
- `src/components/Sidebar.tsx` (kabuk + `SidebarSection`)
- `src/components/ThemeSwitcher.tsx`
- `src/components/LanguageSwitcher.tsx`
- `src/components/PrivacyIndicator.tsx`
- `src/components/PrivacyModal.tsx`
- `src/components/StorageQuotaPanel.tsx`
- `src/features/upload/UploadButton.tsx` (sidebar CTA)
- `src/features/save-load/SaveLoadButtons.tsx`
- `src/features/filters/pinned/ManagePinnedFiltersButton.tsx`
- `src/features/column-settings/ColumnSettingsButton.tsx`
- `src/features/column-settings/ColumnMatchCheckButton.tsx`
- `src/features/value-groupings/ValueGroupingsButton.tsx`
- `src/app/App.tsx` (sadece sidebar bölgesinin JSX'i — divider'lar, bölüm sıralaması)

**Alt-faz 2 — Üst Bar:**
- `src/components/ModeToggle.tsx`
- `src/features/filters/FilterBar.tsx`
- `src/features/filters/FilterChip.tsx`
- `src/features/compare/CompareConfigPanel.tsx`
- `src/features/compare/CompareEmptyHint.tsx`
- `src/app/App.tsx` (sadece compare banner JSX'i + üst bar yerleşimi)

**Token genişletmesi (her iki alt-faz için ortak):**
- `src/themes/tokens.css` — yalnızca **eksik** token'lar eklenir (mevcut renkler
  değişmez). Eklenecekler: `--text-*`, `--space-*`, `--weight-*`, `--radius-full`,
  `--sidebar-width`, `--transition-sidebar`, `--transition-opacity`,
  `--color-warning`. Bkz. `design_files/colors_and_type.css`.

### Dokunulmayacak alanlar (Stop List)

`src/store/**`, `src/engine/**`, `src/workers/**`, `src/persistence/**`,
`src/lib/**`, `src/hooks/**`, `src/types/**`, `src/i18n/**` (yalnızca yeni
string anahtarları eklenebilir), `src/widgets/**`, `src/features/dashboard/**`,
`src/features/export/**`, `src/features/save-load/{apply,column-match,export-config,import-config}.ts`,
`tests/**`. Tüm modaller (QueryBuilder, ColumnSettings, ValueGroupings, ImportReview)
da kapsam dışında.

---

## Onay Protokolü (zorunlu)

`design_handoff_dashboard_ui_refresh/README.md` "EN KRİTİK 5 KURAL" bölümünde
tanımlanan akışı bileşen bazında uygulayacağım:

1. Bileşeni oku → tasarım referansı ile karşılaştır
2. Numaralı diff listesi çıkar (sadece görsel farklar, satır satır değil bileşen
   bazında batch'lenmiş)
3. Listeyi kullanıcıya sun ve **A (uygula) / B (mevcudu koru) / C (karma)**
   seçeneklerini bekle
4. Sadece **onaylanan** diff'leri uygula
5. `tsc --noEmit` + `vitest run` + `eslint` yeşil olmalı
6. 4 temada (light, dark, minimal, colorful) manuel görsel doğrulama
7. Sonraki bileşene geç (yine onay döngüsü)

**Toplu "tüm farkları uygula" modu yok.** Kullanıcı sessiz kalırsa varsayılan
davranış: **mevcudu koru, sor.**

---

## Alt-faz 1 batch sırası (önerilen)

| Batch | Bileşen(ler) | Tasarım referansı |
|---|---|---|
| 1.0 | `tokens.css` — eksik token'lar | `colors_and_type.css` |
| 1.1 | `Sidebar.tsx` + `App.tsx` sidebar JSX'i (kabuk, section, divider, header, body) | `ui_kits/app/Sidebar.jsx` + `preview/components-sidebar.html` |
| 1.2 | `UploadButton.tsx` | `preview/components-buttons.html` (primary) |
| 1.3 | `ThemeSwitcher.tsx` | `preview/components-theme-switcher.html` |
| 1.4 | `LanguageSwitcher.tsx` | `preview/components-inputs.html` (segmented) |
| 1.5 | `SaveLoadButtons.tsx` | `preview/components-buttons.html` |
| 1.6 | `ManagePinnedFiltersButton.tsx`, `ColumnSettingsButton.tsx`, `ColumnMatchCheckButton.tsx`, `ValueGroupingsButton.tsx` | `preview/components-buttons.html` (secondary) |
| 1.7 | `PrivacyIndicator.tsx` | `preview/components-icons.html` (lock) |
| 1.8 | `PrivacyModal.tsx` | `preview/components-modal.html` |
| 1.9 | `StorageQuotaPanel.tsx` | (tasarımda direkt eşleniği yok — varsayılan koru, kullanıcıya sor) |

## Alt-faz 2 batch sırası (önerilen)

| Batch | Bileşen(ler) | Tasarım referansı |
|---|---|---|
| 2.1 | `ModeToggle.tsx` | `preview/components-theme-switcher.html` (segmented mod kısmı) |
| 2.2 | `FilterChip.tsx` + `FilterBar.tsx` | `preview/components-filter-chips.html` + `ui_kits/app/FilterBar.jsx` |
| 2.3 | `CompareConfigPanel.tsx` + `CompareEmptyHint.tsx` + compare banner | `preview/components-filter-chips.html` alt örnek |

---

## Açık Mimari Sorular (kullanıcının nihai direktifine bırakıldı)

Handoff paketinde **iki farklı sidebar mimarisi** referans olarak veriliyor:

- **Basit referans** (`Sidebar.jsx` + `preview/components-sidebar.html`):
  Tek panel, 280px, slide-in/out, tüm bölümler aynı anda görünür. **Mevcut
  kod tabanı bu yaklaşıma uygun.**
- **İnteraktif prototip** (`ui_kits/app/index.html`): 64px sabit ikon rayı +
  240px açılır alt-panel. Mod toggle üst bara taşınmış, privacy nav rayında.

Bu iki yaklaşım **ölçek bakımından çelişiyor**. Varsayılan olarak basit
referansı esas alacağım; eğer kullanıcı interaktif prototip mimarisini
istiyorsa, bu daha geniş bir yapısal değişiklik gerektirir (bu durumda
plan revize edilmeli).

---

## Gate kriterleri (her bileşen için)

- ✅ Diff listesi sunulmuş ve onaylanmış
- ✅ Sadece onaylananlar uygulanmış
- ✅ `tsc --noEmit`: 0 hata
- ✅ `vitest run`: tüm testler geçiyor
- ✅ `eslint`: 0 hata
- ✅ 4 temada manuel görsel doğrulama
- ✅ TR/EN i18n çalışıyor (yeni string varsa her iki dile eklendi)

## Faz çıktıları

- `docs/phases/11-plan.md` (bu dosya) — phase açılışında commit
- `docs/phases/11-sidebar-diff-inventory.md` — alt-faz 1 batch 1.1 için diff listesi
- (her batch için ayrı diff envanteri dosyası ya da chat içinde sunum)
- `docs/phases/11-report.md` — faz kapanışında commit
- `docs/SESSION_STATE.md` — güncelleme
