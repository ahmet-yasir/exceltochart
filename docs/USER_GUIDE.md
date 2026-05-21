# Kullanım Kılavuzu — ExcelToCharts

> Bu kılavuz uygulamanın **tüm kullanım senaryolarını** içerir. Her
> butonun, her ayarın ne işe yaradığı; gizlilik kısıtları; dışa
> aktarım sınırları; klavye kısayolları.

ExcelToCharts, **veri tarayıcıdan dışarı çıkmadan** çalışan bir
self-servis BI panosudur. Excel veya CSV yüklersiniz, kendi
gösterge tablonuzu kurarsınız, hiçbir veri internete gönderilmez.

---

## 1. Genel akış

1. **Veri yükle** (sol kenar çubuğu → "Veri" sekmesi → "Dosya yükle"
   veya boş ekrandaki büyük damla bölgesi).
2. **Widget ekle** (sol kenar çubuğu → "Widget" sekmesi → kart tipini
   seç, kolonu/agregasyonu pickle, "Ekle").
3. **Filtre uygula** (üst filtre çubuğunda pinned slot'lar veya
   "Filtre" sekmesinden ek filtre kolonları).
4. **Dışa aktar** (sol kenar çubuğu → "Pano" sekmesi → Excel/PDF/JSON).

---

## 2. Sol kenar çubuğu (Sidebar)

64 piksel genişliğinde ince ana çubuk + tıkladığınızda açılan 240
piksellik alt-panel. Aynı anda yalnızca bir alt-panel açıktır.

### 2.1 Veri sekmesi (Data)

- **Dosya yükle butonu**: `.csv`, `.xlsx`, `.xls` dosyaları kabul eder.
  Tek bir dosya yükleyebilirsiniz (birden çok seçerseniz ilki alınır).
  Veriler tarayıcı işçisinde (Web Worker) ayrıştırılır; ana iş parçacığı
  donmaz.
- **Yüklenen veri özeti**: dataset adı + satır sayısı + sütun sayısı.
  Pano adının yanındaki kalem simgesine tıklayıp dashboard adını
  düzenleyebilirsiniz.
- **Yükleme durumu/hata**: yükleme sırasında spinner, hata olursa
  kırmızı uyarı görünür.

### 2.2 Widget sekmesi (Widget ekle)

Yeni bir widget'ı bu form üzerinden eklersiniz.

- **Tip seçici**: 5 widget türü:
  - **KPI** — tek sayı kartı. Sadece bir metrik + bir agregasyon.
  - **Bar (Çubuk)** — dikey bar chart. Grup kolonu + metrik.
  - **Line (Çizgi)** — çizgi grafik. Zaman serileri için ideal.
  - **Pie (Pasta)** — kategorik dağılım. Sadece *Normal* modda.
  - **Karşılaştırma Tablosu** — sadece *Karşılaştırma* modunda; iki
    dönem arasında en çok artan/azalan ilk N kategoriyi gösterir.
- **Mevcut olmayan tip**: aktif moda uygun değilse buton devre dışı,
  tooltip neden olduğunu açıklar.
- **Metrik kolonu**: hangi kolon üzerinde hesaplanacak. Sayısal kolon
  zorunlu **değildir** — `count` ve `count_distinct` her tip için
  çalışır.
- **Agregasyon**: `sum`, `avg`, `min`, `max`, `count`, `count_distinct`,
  `median`. Sayısal olmayan kolonlarda sadece son ikisi kullanılabilir.
- **Grup kolonu (groupBy)** — KPI dışındaki widget'lar için zorunlu.
  Tarih kolonu seçilirse otomatik DATE_TRUNC ayarlanır (varsayılan: ay).
- **Limit (üst N)**: kaç satırın görüneceği. Boş bırakırsanız 10
  varsayılır. `0` özel anlamda "Limitsiz".
- **Ekle** butonu yeni widget'ı panoya yerleştirir; yeniden adlandırmak
  için widget üzerinde dişli butonu kullanın.

### 2.3 Filtre sekmesi (Sabit filtreler)

- **Sütun listesi**: hangi kolonların pano üstündeki **pinned filter
  bar**'a (sabit filtre slot'ları) ekleneceğini seçersiniz. Ok
  butonlarıyla sırayı değiştirirsiniz.
- **Arama kutusu**: sütun listesinde hızlı arama.
- **Kaydet**: seçim IndexedDB'ye yazılır; o veri seti + modu için
  kalıcıdır.

### 2.4 Veri konfigürasyon sekmesi (Dataconf)

İki düğme:

- **Sütun ayarları**: otomatik tespit edilen sütun tiplerini manuel
  olarak değiştirin (Phase 6, D-009). Üç hedef tip:
  - **Metin** — VARCHAR.
  - **Sayısal** — DOUBLE. "Türkçe sayı" onay kutusu işaretliyse
    `1.234,56` formatını ayrıştırır.
  - **Tarih** — DATE. Tarih formatı seçici: ISO (YYYY-MM-DD), TR nokta
    (GG.AA.YYYY), TR slash (GG/AA/YYYY), TR tire (GG-AA-YYYY).
  - Uygulama, geçersiz değerleri **NULL'a dönüştürür**, kaynak veriyi
    bozmaz; sadece typed-view yeniden inşa edilir.
- **Değer gruplandırma**: iki tür:
  - **Kategorik eşleştirme (Map)**: `"ist"`, `"İstanbul"`, `"istanbul"`
    → `"Istanbul"`. Türkçe büyük/küçük harf duyarsız karşılaştırma. Çoklu
    seçim + tek hedef etiket atama UI'ı.
  - **Sayısal bin'ler**: yaş grupları, gelir aralıkları vs. Her bin
    `min` (dahil), `max` (hariç), `label` taşır. Boş `min` = -∞, boş
    `max` = +∞.
  - Dönüşümler **query-time** uygulanır; veri değişmez. Kaldırılırsa
    label'lar eski hâline döner.

### 2.5 Pano sekmesi (Dashboard)

Pano düzeyi araçlar:

- **JSON olarak kaydet** — şu anki pano (her iki mod, layouts,
  widget'lar, filtreler, value-groupings) `.json` dosyasına indirilir.
- **JSON'dan yükle** — bir `.json` seçtiğinizde önce **eşleştirme
  modal'ı** açılır. Mevcut sütunlarla içeri alınan sütunlar arasında
  her satırda manuel mapping/skip kararı verirsiniz (otomatik
  uygulanmaz — D-022).
- **Excel'e aktar** — üç sayfalı `.xlsx`:
  1. **Veri** — pano tablosunun filtrelenmiş satırları.
  2. **Grafik Verisi** — her chart için ayrı blok.
  3. **Grafikler** — chart PNG snapshot'ları.
  - Limitler: **500 000 satır üzeri uyarı**, **1 000 000 satır kesin
    durdurma** (Excel'in kendi sınırı, D-023).
- **PDF'e aktar** — A4 yatay, kapak sayfası + her grafik için tek
  sayfa (D-024). Roboto fontu Türkçe karakter koruması için gömülü
  (D-030).
- **Eşleşmeleri kontrol et** — son içeri alınan JSON için yeniden
  mapping modal'ını açar (kullanıcı veriyi değiştirdikten sonra
  mappingleri gözden geçirmek için).

### 2.6 Görünüm sekmesi (Appearance)

- **Tema seçici**: 4 tema, anlık geçiş (CSS değişkenleri, React
  yeniden render olmaz):
  - **Light** — varsayılan, beyaz arka plan, mavi vurgular.
  - **Dark** — koyu arka plan, yumuşak mavi-mor vurgular.
  - **Minimal** — gri tonları, dikkat dağıtmayan iş akışı.
  - **Colorful** — magenta-mor vurgular, neşeli sunumlar.
- **Dil seçici**: TR / EN. Varsayılan tarayıcı diline göre seçilir
  (D-028); TR fallback. Seçim IndexedDB'de saklanır.

### 2.7 Gizlilik göstergesi

Çubuğun en altındaki yeşil kilit ikonu. Tıklayınca **gizlilik modal**'ı
açılır:

- "Sıfır sunucu" — backend yok, hiçbir veri internete gönderilmez.
- "Veri egemenliği" — tüm ayrıştırma, filtreleme, agregasyon
  tarayıcıda yapılır.
- "Telemetri yok" — analitik / hata raporlama yok.
- "Kalıcılık" — sadece IndexedDB ve OPFS; localStorage kullanılmaz.

---

## 3. Üst bar

- **Pano adı**: tıkladığınızda inline düzenlenebilir. Boş bırakırsanız
  dosya adına geri döner.
- **Mod toggle** (sağ): Normal ↔ Karşılaştırma. Sadece veri yüklüyken
  görünür.

---

## 4. Mod yapısı (D-020)

Pano iki tamamen izole moda sahiptir. Mod değiştirdiğinizde widget'lar,
layout, sabit filtreler **tamamen yenilenir**.

### 4.1 Normal mod

Standart pano: KPI + grafik + tablo. Tüm widget tipleri burada
desteklenir (Karşılaştırma Tablosu hariç).

### 4.2 Karşılaştırma modu (Compare)

İki tarih dönemi arasında veri karşılaştırması yapar. Pano üst kısmında
ek bir **Karşılaştırma yapılandırma paneli** belirir:

- **Tarih kolonu seçici**: yalnızca DATE/TIMESTAMP kolonları listelenir.
- **Granülerlik**: Aylık / Çeyrek / Yarıyıl / Yıllık.
- **Dönem A & Dönem B**: yıl + alt-dönem dropdown'ları.
- **Karşılaştır butonu**: yapılandırmayı kaydeder, widget'lar A vs B
  renderine geçer.
- **Temizle butonu**: yapılandırmayı siler, panoyu boşaltır.

Konfigürasyon yapılmadan widget eklerseniz "Önce karşılaştırma
ayarlarını seçin" banner'ı görünür.

KPI widget'ları compare modda **delta + yüzde** gösterir (▲ / ▼ ok +
yeşil/kırmızı renk).

### 4.3 Karşılaştırma Tablosu (Compare Table) widget'ı

Sadece compare modda eklenebilir. Sol tarafta "En çok kazananlar",
sağ tarafta "En çok kaybedenler" tabloları. Her satır:
kategori | Dönem A değeri | Dönem B değeri | Fark | % Değişim.

---

## 5. Filtre çubuğu (FilterBar)

Pano üzerinde, widget grid'inin hemen üstünde.

### 5.1 Sabit filtre slot'ları (PinnedFilterBar)

Filtre sekmesinden seçtiğiniz her sütun bir slot olarak görünür. Sütun
tipine göre UI değişir:

- **Metin slot'u**: çoklu seçim popover'ı (Excel-style). Distinct
  değerlerin yanında frekans rozeti (D-013). Arama kutusu + scroll'lu
  liste.
- **Sayısal slot**: operatör seçici (`=`, `≠`, `>`, `≥`, `<`, `≤`,
  `between`, boş/dolu) + bir veya iki sayı input'u.
- **Tarih slot**: "Başlangıç" + "Bitiş" date input'ları. Tek başına
  doldurursanız `>=` veya `<=` filtresi olur; ikisi de doluysa
  `between` (D-017).

Her slot **draft** mantığıyla çalışır — yazdığınız her şey **uygula
butonuna** basana kadar gerçek filtreye dönüşmez. Yandaki "↻" buton'u
draft'ları sıfırlar.

### 5.2 Manuel filtre çipleri

Sabit slot'ların altında, varsa manuel olarak eklenen ek filtreler
**çip** olarak görünür. Her çipin yanında `×` butonu vardır;
"Tümünü temizle" linki sağda.

**Drill-down filtreleri** (chart üzerine tıklama ile gelir) D-016
gereği şu an devre dışıdır.

---

## 6. Widget kontrolleri (üst bar)

Her widget'ın başlık çubuğunda:

- **Sürükleme tutamacı** (sol nokta gridi) — react-grid-layout ile
  yer değiştirmek için sürükleyin.
- **Başlık** — widget adı.
- **Ekstra alan** (orta): chart'lar için "Yeniden yükle" + "PNG indir"
  butonları; data table için Excel export butonu.
- **Dişli (ayarlar)** — sağ panel açar:
  - Başlığı düzenleme.
  - Limit değiştirme.
  - Not ekleme (widget altında italik footer olarak görünür).
  - **Grafik seçenekleri** (chart'lar için):
    - Lejant göster/gizle.
    - X/Y ekseni etiket göster/gizle.
    - X ekseni etiketi başlığı + ekseni başlığı yazısı.
    - X ekseni rotasyon derecesi.
    - Eksen başlık font boyutu.
    - Renk paleti: default, vibrant, pastel, cool, warm, mono.
    - Bar'a özel: çubuk üstü etiketleri göster.
    - Line'a özel: çizgileri yumuşat (smooth).
    - Pie'a özel: label formatı (yüzde / değer / her ikisi / ad / ...),
      label pozisyonu (dış / iç), donut modu, "Toplam: N" overlay.
  - **Metrik etiketi** — varsayılan `${agg} ${col}` yerine özelleştirin.
  - **Seri kırılımı (Breakdown)**: ek bir kolonun her benzersiz
    değerinin ayrı seri olarak çizilmesi (yalnızca bar + line). Top-N
    serisi default 8.
  - **Tarih bucket** — DATE groupBy için bucket: gün/ay/yıl.
  - **SQL göster** — uzman kullanıcılar için chart'ı üreten SQL'i
    önizleme.
- **× (kapat)** — widget'ı kaldırır. Pano kalıcı (IndexedDB) — geri
  dönmek için Pano sekmesinden JSON yükleyebilirsiniz.

---

## 7. Veri tablosu (DataTable)

Pano grid'in en altında her zaman görünür. TanStack Table powered.

- **Sayfa boyutu**: 25 (D-011, ilk 100'dü; widget yüksekliğine sığması
  için düşürüldü).
- **Sütun görünürlüğü**: tabloyu yatay olarak göremiyorsanız belirli
  sütunları gizleyebilirsiniz. Gizlenen sütunlar Excel export'a da
  dahil edilmez.
- **Sıralama**: sütun başlığına tıklayarak. Tarih sütunları DD.MM.YYYY
  formatında gösterilir.
- **Excel butonu** (başlık çubuğunda): tablo dahil tüm pano verisini
  + chart'ları + chart PNG'lerini Excel'e aktarır.

---

## 8. Tema & dil değişikliği

- Tema **anlık** geçer. Hiçbir widget yeniden render olmaz; sadece CSS
  değişkenleri güncellenir.
- Dil değişikliği React yeniden render tetikler — chart axis label'ları,
  tooltip'ler, modal başlıkları hepsi anında çevrilir.
- Her ikisi de IndexedDB `preferences` tablosunda saklanır.

---

## 9. Depolama paneli (StorageQuotaPanel)

Sol panelin alt kısmında her zaman görünür çubuk.

- **Yeşil bar** — kullanım < 80%, normal.
- **Sarı bar** — 80%–94% arası uyarı.
- **Kırmızı bar** — ≥ 95%, yeni upload bloke edilir (D-027).
- **"Tüm verileri temizle"** linki — Dexie + IndexedDB + worker tüm
  tabloları wipe eder. `confirm()` dialog'u sorar.

---

## 10. Kısıtlar ve sınırlar

- **Maks satır sayısı**:
  - 100 000 satır en stabil; 1 milyon satıra kadar test edilmiş
    (brief §5 stress hedefi).
  - **Excel export hard limit**: 1 000 000 satır.
  - **Excel export uyarı eşiği**: 500 000 satır.
- **Dosya formatları**: `.csv`, `.xlsx`, `.xls`. Diğer formatlar
  reddedilir.
- **Karakter kodlaması**: CSV'ler önce UTF-8 olarak okunur. Bozuksa
  otomatik latin1'e fallback yapılır (Windows-1254 Türkçe Excel
  export'ları için).
- **Yüzde sütunları**: XLSX'te `%` formatlı sayısal sütunlar otomatik
  algılanır ve metadata'da `displayFormat: 'percent'` taşır.
- **Sabit oturum**: tarayıcı sekmesini kapatırsanız mevcut filtre
  durumu kaybolur ama veri (DuckDB OPFS), pano yapısı (Dexie) ve
  tema/dil tercihleri korunur. Bir sonraki açılışta veri seti
  hâlâ orada.
- **Birden fazla dosya**: aynı anda tek aktif dataset. Yeni dosya
  yüklenirse aktif dataset değişir; ama eski dataset OPFS'te kalmaya
  devam eder (storage panelinde sayılır).
- **Drill-down**: D-016 gereği devre dışı. Chart click handler'ları
  kodda korunuyor ama kullanıcıya açılmıyor.

---

## 11. Klavye kısayolları & erişilebilirlik

- **Tab / Shift+Tab** — odak hareketi. Sidebar açıkken focus-trap aktif
  olmaz; modal'lar focus-trap eder.
- **Escape** — modal'ı, sub-panel'i veya right-panel'i kapatır.
- **Enter** (Pano adı düzenleyici) — değişikliği uygular.
- **Escape** (Pano adı düzenleyici) — değişikliği iptal eder.
- **"Skip to content" link'i** — Tab ile odaklanınca görünür; sidebar'ı
  atlamak için screenreader/klavye kullanıcılarına yardımcı olur.
- ARIA: tüm chartlar `role="img"`, butonlar `aria-label` taşır.

---

## 12. Geliştirici (dev) paneli

`?dev=1` query param'ı veya `npm run dev` ile geliştirme build'inde
sağ üst köşede görünür siyah overlay (D-029):

- **FPS** — son saniyenin rAF FPS'i.
- **Last query** — son sorgu süresi (ms).
- **p95 (30)** — worker'ın son 30 sorgusunun p95'i.
- **Cache** — hit oranı + cache boyutu.
- **Heap** — JS heap kullanımı (sadece Chrome).

Production'da varsayılan kapalı.

---

## 13. Sık sorulan sorular

### Verilerim güvende mi?

Evet. Hiçbir veri tarayıcınızdan çıkmaz. Network sekmesi (DevTools)
normal kullanımda boştur — sadece ilk açılışta uygulama bundle'ı
indirilir (statik dosyalar). Veri yükleme, ayrıştırma, sorgu, dışa
aktarım hepsi tarayıcıda olur.

### Hangi tarayıcıları desteklersiniz?

DuckDB-WASM'in çalışması için Chrome, Firefox, Edge (modern sürümleri),
Safari 16+. SharedArrayBuffer için COOP/COEP header'ları gerek;
GitHub Pages deploy'unda bunu `coi-serviceworker.js` shim'i sağlıyor.

### Pano kaydetmem gerekir mi?

Otomatik olarak IndexedDB'ye kaydedilir. Sadece **paylaşmak** veya
**yedeklemek** istediğinizde "JSON olarak kaydet" gereklidir.

### Aynı dosyayı tekrar yükleyince eski filtrelerim geri gelir mi?

Dataset ID dosya adından deterministik olduğu için, aynı dosyayı tekrar
yüklerseniz **pano adı, widget'lar, layouts, sabit filtreler** geri
gelir. Manuel filtre çipleri (session state) gelmez — her upload sonrası
sıfırlanır.

### Bir sütunu yanlış tip olarak algıladı, ne yapabilirim?

Veri konfigürasyon sekmesi → Sütun ayarları → o sütun → istediğiniz
tipi seç → Uygula. Yeniden tipleme **kaynak veriyi değiştirmez**;
sadece DuckDB view'ı tekrar inşa edilir. Geçersiz değerler NULL olur.

### "Diğer" etiketi nasıl ekleniyor?

Phase 10 step 6'da MapEditor'dan `fallback`/`otherLabel` UI'ı
kaldırıldı. Mevcut JSON import'larında bu field korunuyor (legacy
support), ama yeni gruplandırmalar `as_is` (eşleşmeyen değerler
olduğu gibi kalır) default'una düşer.

### PDF veya Excel export hata veriyor

- **"Çok fazla satır"** — 1 milyon limitini aştınız. Filtreyi
  daraltın.
- **"Hazır grafik bulunmadı"** — PDF export için önce panoda en az bir
  chart widget'ı oluşturmalısınız.
- **PDF'te Türkçe karakter `□` görünüyor** — Roboto font yüklenmedi;
  ağ engelleyici varsa `?dev=1` ile kontrol edin.

### Dataset birden fazla sayfalı XLSX yüklersem?

Sadece **ilk sayfa** alınır. Birden fazla sayfayı kullanmak için
sayfaları ayrı XLSX'lere bölmeniz gerekir. Bu kısıtlama Phase 1
zaferinden beri sabit.
