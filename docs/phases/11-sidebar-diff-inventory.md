# Phase 11 — Batch 1.1 — Sidebar Shell Diff Inventory

**Component:** `src/components/Sidebar.tsx` (kabuk + `SidebarSection`) +
`src/app/App.tsx`'in sidebar bölgesindeki inline divider'lar
**Design refs:** `design_files/ui_kits/app/Sidebar.jsx` +
`design_files/preview/components-sidebar.html`
**Status:** Onay bekliyor — kullanıcı onayı olmadan hiçbir diff uygulanmaz.

---

## ⚠️ Önce: Açık Mimari Sorusu (M)

Handoff paketinde iki çelişen sidebar mimarisi referansı var. Bu envanter
**basit referansı** (`Sidebar.jsx` + `preview/components-sidebar.html`) esas
alıyor; bu mevcut tek-panel 280px yaklaşımıyla uyumlu.

**M1.** İnteraktif prototip (`ui_kits/app/index.html`) çok farklı bir yapı
gösteriyor: 64px sabit ikon rayı + 240px açılır alt panel. Mod toggle üst
bara taşınmış, privacy nav rayının altına yerleşmiş. Bu yapısal değişiklik
mi istiyorsun yoksa basit referans yeterli mi? **A: Basit referans / B:
İnteraktif prototip mimarisi (plan revizyonu gerekir) / C: Karma — şu kısmı.**

> Aşağıdaki diff listesi `A` yanıtı varsayar. `B` ya da `C` seçilirse bu
> envanter atılır ve yeni bir tane yazılır.

---

## Sidebar açma butonu (closed state — hamburger)

Konum: [src/components/Sidebar.tsx:21-39](../src/components/Sidebar.tsx#L21-L39)
Tasarım: `Sidebar.jsx:7-27` + `components-sidebar.html:54-56`

| # | Konu | Mevcut | Tasarım | Not |
|---|---|---|---|---|
| 1 | Buton boyutu | `w-9 h-9` (36×36) | 34–36 (preview: 34, jsx: 36) | Küçük fark; preview 34px |
| 2 | Border radius | `rounded-lg` (8px) | 8px | Aynı |
| 3 | Shadow | `shadow-md` (Tailwind, sabit) | `0 1px 4px var(--color-shadow)` (jsx) veya `0 1px 3px rgba(15,23,42,0.08)` (preview) | Mevcut shadow tema bağımsız; tasarım `--color-shadow` üzerinden tema duyarlı |
| 4 | Top/left konumu | `top-3 left-3` (12px) | `top:12, left:12` | Aynı |
| 5 | İkon stroke kalınlığı | `strokeWidth="2"` | 2 (jsx) / 2 (preview) | Aynı (fark yok) |

## Sidebar paneli (open state)

Konum: [src/components/Sidebar.tsx:49-58](../src/components/Sidebar.tsx#L49-L58)
Tasarım: `Sidebar.jsx:40-51`

| # | Konu | Mevcut | Tasarım | Not |
|---|---|---|---|---|
| 6 | Genişlik | inline `width: 280px` | `width: 280` | Aynı; ama tasarımdaki `--sidebar-width` token'ına bağlanabilir (yeni eklenirse) |
| 7 | Sabit shadow | `shadow-xl` (Tailwind, her zaman aktif) | Sadece açıkken: `boxShadow: '0 20px 40px var(--color-shadow)'` | Tasarım kapalıyken shadow YOK, açıkken büyük tema-duyarlı shadow |
| 8 | Z-index | `z-[150]` | 150 | Aynı |
| 9 | Border | `borderRight: '1px solid var(--color-border)'` | aynı | Aynı |

## Backdrop (mobile)

Konum: [src/components/Sidebar.tsx:42-47](../src/components/Sidebar.tsx#L42-L47)
Tasarım: `Sidebar.jsx:30-38`

| # | Konu | Mevcut | Tasarım | Not |
|---|---|---|---|---|
| 10 | Görünürlük | `sm:hidden` (sadece mobilde) | Her boyutta gösterilir | Tasarım masaüstünde de backdrop koyar; mevcut yaklaşım daha az invaziv. Davranış değişikliği. |
| 11 | Opaklık | `bg-black/30` | `rgba(0,0,0,0.3)` | Aynı |
| 12 | Z-index | `z-[149]` | 149 | Aynı |

## Header

Konum: [src/components/Sidebar.tsx:61-90](../src/components/Sidebar.tsx#L61-L90)
Tasarım: `Sidebar.jsx:52-75` + `components-sidebar.html:9-29`

| # | Konu | Mevcut | Tasarım | Not |
|---|---|---|---|---|
| 13 | Padding | `px-4 py-3` (16×12) | `padding: '10px 14px'` (jsx + preview) | 16→14 yatay, 12→10 dikey — biraz daha kompakt |
| 14 | Gap | `gap-2` (8px) | `gap: 8` | Aynı |
| 15 | Brand font-size | `text-base` (16px) | jsx: 14px, preview: 13px | Daha küçük, kompakt. Önerim: 14px (jsx) |
| 16 | Brand font-weight | `font-semibold` (600) | 600 | Aynı |
| 17 | Border-bottom | var | var | Aynı |
| 18 | Kapatma butonu boyutu | `w-7 h-7` (28×28, rounded background area) | Tasarımda kutu yok — sadece padding 2, ikon 13-14 | Kapatma butonu basitleşir, arkaplanı kaybeder |
| 19 | Kapatma ikonu boyutu | 14×14 | jsx: 14, preview: 13 | Yakın |
| 20 | Kapatma renk | `color: var(--color-muted)` | `color: var(--color-muted)` (jsx) / `#94a3b8` (preview) | Aynı |
| 21 | Kapatma hover | `hover:opacity-80` | yok (mevcut kal) | Tasarımda explicit yok; mevcudu koru önerisi |

## Body (children container)

Konum: [src/components/Sidebar.tsx:92-95](../src/components/Sidebar.tsx#L92-L95)
Tasarım: `Sidebar.jsx:78` + `components-sidebar.html:12`

| # | Konu | Mevcut | Tasarım | Not |
|---|---|---|---|---|
| 22 | Padding | `p-3` (12px) | jsx: 10, preview: 10px | 12→10 — biraz daha kompakt |
| 23 | Gap (bölümler arası) | `gap-1` (4px) | jsx: 2, preview: 2px | 4→2 — bölümler birbirine daha yakın |

## SidebarSection (başlık + içerik wrapper)

Konum: [src/components/Sidebar.tsx:104-124](../src/components/Sidebar.tsx#L104-L124)
Tasarım: `Sidebar.jsx:86-101` + `components-sidebar.html:14`

| # | Konu | Mevcut | Tasarım | Not |
|---|---|---|---|---|
| 24 | İçerik gap | `gap-2` (8px) | `gap: 6` (jsx) | 8→6 — biraz daha sıkı |
| 25 | Başlık font-size | `text-[11px]` (11px) | jsx: 11, preview: 10 | jsx-tutarlı 11 öneririm |
| 26 | Başlık font-weight | `font-semibold` (600) | jsx: 700, preview: 700 | **600→700** — daha kalın |
| 27 | Başlık letter-spacing | `tracking-wide` (0.025em) | jsx: 0.05em, preview: 0.07em | **0.025em→0.05-0.07em** — daha geniş tracking |
| 28 | Başlık padding | `px-1` (4px yatay) | `padding: '0 4px'` | Aynı |
| 29 | Başlık üst boşluk | yok | jsx: `marginTop: 2` | Eklenecek 2px üst boşluk |
| 30 | Başlık alt boşluk | yok (gap üstlenir) | preview: `margin-bottom: 4` | gap yerine explicit margin-bottom önerisi |

## App.tsx içindeki inline divider'lar (sidebar bölgesi)

Konum: [src/app/App.tsx:176-179](../src/app/App.tsx#L176-L179) ve diğer 5 tekrar
(toplam 6 yer)
Tasarım: `Sidebar.jsx:103-105` (`SidebarDivider` componenti) +
`components-sidebar.html:13`

| # | Konu | Mevcut | Tasarım | Not |
|---|---|---|---|---|
| 31 | Divider implementasyonu | Her yerde inline JSX: `<div className="my-1 border-t" style={{borderColor:'var(--color-border)'}} />` | Yeniden kullanılabilir `SidebarDivider` componenti, `<hr>` element olarak | Yapısal: `Sidebar.tsx`'ye `SidebarDivider` export et, App.tsx 6 yerde inline yerine `<SidebarDivider />` çağırsın. **Davranış değişmez** ama JSX 6 yerden değişir. |
| 32 | Divider boşluğu | `my-1` (4px yukarı + 4px aşağı) | jsx: `margin: '6px 0'`, preview: `6px 0` | 4→6 — divider'lar biraz daha nefes alır |
| 33 | Divider rengi/kalınlığı | `border-t` + `borderColor: var(--color-border)` | aynı | Aynı |

## PrivacyIndicator wrapper (App.tsx içindeki konumlandırma)

Konum: [src/app/App.tsx:247-249](../src/app/App.tsx#L247-L249)
Tasarım: `components-sidebar.html:46-49` (`.privacy` class)

| # | Konu | Mevcut | Tasarım | Not |
|---|---|---|---|---|
| 34 | Wrapper class | `mt-auto pt-3 pb-2 px-1` (auto-margin bottom) | preview: `margin: 8 4 4` + `padding: 5 10` | Mevcut `mt-auto` davranışı korunsun (en alta itme); ama padding'leri preview'e yaklaştır |

> Not: PrivacyIndicator bileşeninin **içindeki** görsel diff'i ayrı bir batch'te
> ele alacağız (Batch 1.7). Bu maddede sadece App.tsx içindeki wrapper söz konusu.

---

## Onay formatı

Lütfen aşağıdaki gibi yanıt ver:

```
M1: A
1A 2B 3A 4A 5A
6A 7A 8A 9A 10B 11A 12A
13A 14A 15A 16A 17A 18A 19A 20A 21B
22A 23A
24A 25A 26A 27A 28A 29A 30A
31A 32A 33A
34A
```

Veya gruplar halinde:
- "Hepsi A (default davranış: yeni tasarımı uygula)"
- "10, 18, 21 hariç hepsi A"
- "Mimari değişiklik (M1) B, gerisi atılsın, yeni envanter yaz"
- "Şimdilik sadece typography'i değiştirelim — 25, 26, 27 A, gerisi B"

---

## Önerimlerimde dikkat ettiğim noktalar

- **Davranış değişikliği yok** — sadece className/style/markup.
- **Token kullanımı** — yeni hardcoded hex/px değer eklemiyorum; gerekirse
  `tokens.css`'e eklenecek token'ları flagle (M1 yanıtından sonra Batch 1.0
  olarak ele alırız).
- **i18n** — bu batch'te yeni metin eklenmiyor; sadece görsel.
- **Test riski düşük** — Sidebar için unit testi yok; davranış aynı kalırsa
  vitest etkilenmez.

## Test ve doğrulama (uygulama sonrası)

- `npm run typecheck` — 0 hata bekleniyor
- `npm test` — mevcut testler geçer (260+7=267 testin etkilenmemesi gerek)
- `npm run lint` — 0 hata
- 4 temada manuel kontrol: sidebar açık/kapalı, hamburger görünür, kapatma
  butonu çalışır, dividers ve section başlıkları doğru
