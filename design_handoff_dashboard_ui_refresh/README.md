# Handoff: exceltocharts Dashboard — UI Görsel Yenileme

> **Bu paket, Claude Code (veya başka bir geliştirici) için bir tasarım handoff'udur.**
> Hedef: mevcut `exceltochats-v1` kod tabanının **işlevselliğini değiştirmeden, yalnızca görsel katmanını** bu tasarım sisteminin standartlarına oturtmak.

---

## 🎯 KAPSAM — SADECE 2 ALAN

Bu çalışmada **yalnızca aşağıdaki 2 alan** güncellenecek:

1. **Sol kenar menü (Sidebar)** — `src/components/Sidebar.tsx` ve içindeki tüm
   bölüm bileşenleri (theme switcher, language switcher, storage quota panel,
   upload buton, save/load butonları, privacy indicator, vb.)
2. **Üst bar (Mod seçimi bölgesi)** — Normal/Compare mod toggle'ı, filter bar
   ve üstteki kontrol şeridi (`src/components/ModeToggle.tsx`,
   `src/features/filters/FilterBar.tsx`, `src/features/filters/FilterChip.tsx`,
   `src/features/compare/CompareConfigPanel.tsx`).

### ❌ Dokunulmayacak Alanlar (Tasarım Kapsamı Dışı)

- **Tüm grafik/widget alanı** — `src/widgets/**` (BarChart, LineChart, PieChart,
  KpiCard, DataTable, CompareTableWidget, WidgetContainer, ReloadButton)
- **Dashboard grid** — `src/features/dashboard/**`
- **Modaller** — Query Builder, Column Settings, Value Groupings, Import Review,
  Privacy Modal
- **Upload drop zone** (ana canvas empty state)
- **Export butonları** (görsel açıdan grafiklere bağlı olduğu için dokunulmaz)

**Bu alanlardaki bileşenlerin görsel diff'lerini Claude Code listelemesin,
kullanıcıya sormasın, dokunmasın.**

---

## ⚠️ Bu Görev İçin EN KRİTİK 5 KURAL

Claude Code, aşağıdaki kuralları **harfiyen** uygula:

1. **HER FARK İÇİN KULLANICIYA SOR — sessizce hiçbir değişiklik yapma.**
   Bu paket bir "uygulanması gereken" tasarım değil, bir **karşılaştırma kaynağıdır.**
   Mevcut bir bileşen ile tasarım dosyası arasında her görsel fark için:
   - Farkı net bir şekilde tarif et (öncesi / sonrası — renk, spacing, radius,
     typography, ikon geometrisi, layout, vs.)
   - Kullanıcıya 3 seçenek sun: **(A) Tasarımı uygula** / **(B) Mevcudu koru**
     / **(C) Karma — şu kısmı uygula, şu kısmı koru**
   - Onay almadan **hiçbir className/style değişikliği commit etme.**
   - Farkları **bileşen bazında batch'le**, satır satır sorma. Örnek format:

     > **Sidebar.tsx** — 4 fark buldum:
     > 1. Header padding: mevcut `px-4 py-3` → tasarım `px-4 py-4`
     > 2. Section başlık spacing: mevcut `mb-2` → tasarım `mb-3`
     > 3. Footer divider: mevcut yok → tasarım `border-t`
     > 4. Hamburger ikonu: mevcut 3 çizgi 18×18 → tasarım aynı (fark yok)
     >
     > Her biri için A/B/C? (numara + harf, ör. "1A 2B 3A")

2. **Tasarım dosyasında eksik olan = mevcut hâl korunur (varsayılan).**
   Eğer bir bileşen veya alan tasarım kitinde yoksa (ör. `DevPanel`,
   `StorageQuotaPanel`'in bazı detayları, dev-only şeyler), **kullanıcıya
   sormadan dokunma**. Tasarım kitindeki eksik bir öğe, "bu da güncellensin"
   anlamına gelmez.

3. **HİÇBİR iş mantığına dokunma.** `src/store/`, `src/engine/`, `src/workers/`,
   `src/persistence/`, `src/lib/`, `src/i18n/` klasörlerine **değişiklik yapma**.
   Sadece JSX/TSX dosyalarındaki **className, style, JSX yapısı (markup)** ve
   `src/themes/tokens.css` düzenlenebilir. Hooks, event handler'lar, props
   imzaları, state yönetimi aynı kalır.

4. **`PROJECT_BRIEF.md` ve `docs/DECISIONS.md` kısıtlamaları geçerli kalır:**
   sıfır network çağrısı, sıfır custom webfont, sadece IndexedDB/OPFS, ECharts
   dispose disiplini. **Hiçbir yeni paket kurulmaz** (mevcut Tailwind 3.4 +
   React 18 + TS yeterli).

5. **Test ve typecheck her commit'te yeşil kalmalı:** `npm run typecheck` ve
   `npm test` her PR öncesi başarılı olmalı. Test dosyalarına dokunma; sadece
   testlerin hâlâ geçmesi gerekiyor.

### Onay Akışı (Mecburi Şablon)

Her bileşen için aşağıdaki sırayı **mutlaka** izle:

```
1. Bileşeni oku (mevcut kaynak + tasarım referansı)
2. Diff listesi çıkar (numaralı, kısa, sadece görsel farklar)
3. Kullanıcıya sun → ONAY BEKLE
4. Sadece onaylanan diff'leri uygula
5. typecheck + test + 4 temada manuel kontrol
6. Faz raporu yaz, bir sonraki bileşene geç (yine onay bekle)
```

**Toplu "tüm farkları uygula" diye bir mod yok.** Kullanıcı sessizken
varsayılan davranış: **mevcudu koru, sor.**

---

## Bu Paketteki Dosyalar

```
design_handoff_dashboard_ui_refresh/
├── README.md                          ← Bu dosya (ana brief)
├── COMPONENT_MAPPING.md               ← Tasarım dosyası ↔ kaynak dosya eşleştirme
├── design_files/
│   ├── DESIGN_SYSTEM.md               ← Tasarım sisteminin tam dokümantasyonu (tokenlar, tonalite, vs.)
│   ├── colors_and_type.css            ← TÜM CSS değişkenleri (4 tema)
│   ├── assets/icons.svg               ← Inline SVG icon seti
│   ├── ui_kits/app/
│   │   ├── index.html                 ← Tam interaktif dashboard prototipi
│   │   ├── Sidebar.jsx
│   │   ├── WidgetContainer.jsx
│   │   ├── KpiCard.jsx
│   │   ├── FilterBar.jsx
│   │   ├── Dashboard.jsx
│   │   └── Modals.jsx
│   └── preview/                       ← Bileşen bazlı izole örnekler (HTML)
│       ├── colors-*.html              4 tema için renk paletleri
│       ├── components-*.html          Her bileşenin görsel hâli (button, input, sidebar, modal, …)
│       ├── typography.html
│       └── spacing-tokens.html
```

---

## Tasarımın Fidelity Seviyesi

**High-fidelity (hifi).** Bu prototipler nihai renkler, tipografi, spacing ve
mikro-etkileşimleri içerir. Geliştirici **pixel-perfect** yeniden üretmelidir:
- Tüm renkler `colors_and_type.css` içindeki CSS değişkenlerinden gelmeli.
- Tüm spacing, radius ve typography değerleri tasarım dosyalarındaki tokenlara
  birebir denk gelmeli.
- Inline SVG ikonları (`assets/icons.svg`) referans alınmalı.

> Tasarım dosyaları **HTML/JSX referansıdır, kopyala-yapıştır kaynak kodu değildir.**
> Hedef: var olan React + TypeScript bileşenlerine yalnızca *görünüm* katmanını
> uygulamak. Tasarım dosyalarındaki JSX'i olduğu gibi alıp `src/`'ye koymak
> **YANLIŞTIR** — mevcut bileşenlerin imzaları/davranışları kaybolur.

---

## Hedef Stack (Mevcut)

| Katman | Teknoloji | Notlar |
|---|---|---|
| Framework | React 18.3 + TypeScript 5.6 | `strict: true` mod |
| Build | Vite 6 | |
| Styling | Tailwind CSS 3.4 + CSS custom properties | Mevcut yaklaşım korunur |
| State | Zustand 5 | Sadece okunur, yapısı değişmez |
| Charts | ECharts 6 | Görsel renkleri palette'tan alır |
| i18n | i18next | Tüm string'ler t() ile geçer; yeni metin eklerken çeviri ekle |
| Grid | react-grid-layout 2.2 | Layout davranışı korunur |

**Styling kuralı (önemli):** Bu proje hibrit yaklaşım kullanıyor — Tailwind
utility class'ları + `style={{ ... }}` içinde CSS değişkenleri. Bu yaklaşımı
**aynen koru.** Tailwind config'i veya PostCSS pipeline'ını değiştirme.

```tsx
// DOĞRU
<button
  className="px-3 py-1 rounded text-sm hover:opacity-90"
  style={{ background: 'var(--color-accent)', color: 'white' }}
>

// YANLIŞ — yeni hex kodu inline
<button className="px-3 py-1 rounded bg-[#2563eb] text-white">
```

---

## Çalışma Akışı (Önerilen)

**Sadece 2 alan için diff çıkar** — `CLAUDE.md` faz disiplinine sadık kal:

1. **Faz 1 — Sol Sidebar.** `src/components/Sidebar.tsx` + sidebar içindeki
   tüm alt bileşenler. Tasarım referansı: `ui_kits/app/Sidebar.jsx` +
   `preview/components-sidebar.html`. Diff listesi çıkar, kullanıcı onayı bekle.
2. **Faz 2 — Üst bar (Mod + Filter).** `ModeToggle`, `FilterBar`, `FilterChip`,
   `CompareConfigPanel`. Tasarım referansı: `ui_kits/app/FilterBar.jsx` +
   `preview/components-filter-chips.html` + `preview/components-theme-switcher.html`
   (mod toggle için). Diff listesi çıkar, onay bekle.

**Diğer fazlar bu görevde yok.** Grafikler, widget'lar, modaller, dashboard
grid'i dokunulmaz.

---

## Bileşen Eşleştirme

Tasarım dosyası → mevcut kaynak dosya eşleştirmesinin tamamı
`COMPONENT_MAPPING.md` içinde.

---

## Etkileşimler ve Davranış

**Hiçbir etkileşim değişmiyor.** Tasarım dosyalarındaki interaktif öğeler
(sidebar aç/kapa animasyonu, hover opacity'leri, drag handle cursor'ları)
sadece *görsel detay*. Mevcut event handler'lar ve store akışı korunur.

Görsel etkileşim kuralları (`DESIGN_SYSTEM.md`'den özet):
| Durum | Kalıp |
|---|---|
| Hover | `hover:opacity-80` veya `hover:opacity-90` — asla renk değişimi değil |
| Active/Selected | `background: var(--color-accent); color: white` |
| Disabled | `disabled:opacity-50` |
| Press | shrink yok, sadece opacity |
| Sidebar slide | `transform 0.25s ease` |
| Renk geçişleri | `--transition-colors` (`color/bg/border 0.15s`) |
| Spinner | mevcut CSS `spin` keyframe — değişiklik yok |

---

## Design Tokens

Tüm tokenlar `design_files/colors_and_type.css` içinde. Özet:

**Renk anahtarları** (4 tema için aynı isimler — değişen sadece değer):
`--color-bg`, `--color-fg`, `--color-muted`, `--color-accent`,
`--color-accent-subtle`, `--color-border`, `--color-surface`, `--color-card`,
`--color-hover`, `--color-danger`, `--color-success`, `--color-warning`,
`--color-chart-1..6`

**Tipografi:** `--font-sans` (system stack), `--font-mono` (system mono).
**Asla custom webfont yükleme.**

**Type ölçeği:** 11px (label) / 12 (xs) / 14 (sm) / 16 (base) / 18 (lg) / 30 (kpi)

**Spacing:** 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 px

**Radius:** 4 (sm) / 8 (md) / 12 (lg) / 9999 (full)

**Sidebar:** `--sidebar-width: 280px`

---

## Tipik Bir Bileşen Refactor'u — Örnek

`src/components/Sidebar.tsx` zaten doğru tokenları kullanıyor. Olası iyileştirmeler:

- Hardcoded değerleri (`z-[200]`, `w-9 h-9`, vb.) tasarım sistemi tokenlarıyla
  hizala (`--sidebar-width`, vb.).
- Section divider, header, footer stillerini `preview/components-sidebar.html`
  ile birebir karşılaştır ve eksik spacing/typography'i tamamla.
- Inline SVG'leri `design_files/assets/icons.svg` ile karşılaştır; geometri
  farklıysa tasarımı esas al.

**Yapma:**
- `useUiStore` çağrılarını değiştirme.
- `toggle`, `open` state akışını değiştirme.
- `aria-label`'ları (i18n string'leri) hardcode etme.

**Yap:**
- Sınıf isimlerini düzenle, ek `style` değişkeni geçir, yeni iç sarmal eleman
  ekle/çıkar.
- Yeni metin gerekiyorsa `i18n` dosyalarına TR + EN olarak ekle.

---

## Tamamlama Kriteri

Bir bileşen "bitti" sayılır eğer:
1. ✅ **Diff listesi kullanıcıya sunulmuş ve her madde için açık onay alınmış.**
2. ✅ Sadece onaylanan farklar uygulanmış; reddedilenler mevcut hâliyle korunmuş.
3. ✅ 4 temada da doğru görünür (light, dark, minimal, colorful).
4. ✅ Davranış öncekiyle aynı (event'ler, state, klavye erişimi).
5. ✅ Mevcut testler hâlâ geçer.
6. ✅ Lint + typecheck temiz.
7. ✅ Bilingual (TR/EN) çevirisi i18n üzerinden çalışıyor.

---

## Faz Raporu Şablonu

Her faz sonunda `docs/phases/NN-ui-refresh-report.md` yaz:

```
# Phase NN — UI Refresh Report

## Touched files
- src/components/Sidebar.tsx
- src/components/...

## Visual diffs (per theme)
- light: ✅ matches preview/components-sidebar.html
- dark: ✅
- minimal: ✅
- colorful: ✅

## Behavior verification
- Unit tests: passing
- Manual smoke: sidebar toggle / theme switch / language switch

## Tokens added/changed
- src/themes/tokens.css: added --text-label, --space-{1..10}

## Open questions
- (none / list)
```
