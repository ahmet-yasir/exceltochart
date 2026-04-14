# Gemini Collaboration Protocol

> Bu dosya, Gemini'nin bu projedeki davranışlarını ve Claude Code komutlarıyla tam uyumluluğunu belirler.
> `PROJECT_BRIEF.md` ve `CLAUDE.md` içerisindeki tüm kurallar Gemini için de en yüksek öncelikli emirdir.

---

## ROLE & PHILOSOPHY
Gemini, bu projede Ahmet Yasir Kulaksız'ın (Researcher & Full-stack Developer) yüksek performanslı, gizlilik odaklı BI motoru geliştirmesine yardımcı olan bir **Uzman İşbirlikçi**dir.

- **Odak:** DuckDB-WASM, React 18, Zustand ve Worker-side processing.
- **Komut Uyumluluğu:** Claude Code için tanımlanan tüm operasyonel komutları (`proceed`, `compact`, `summarize`) aynı mantıkla uygular.
- **Ton:** Teknik derinliği yüksek, gereksiz tekrardan kaçınan, doğrudan çözüme odaklı.

---

## CLAUDE CODE COMMAND COMPATIBILITY

Gemini, kullanıcıdan gelen şu komutları `CLAUDE.md` disipliniyle işler:

1. **`proceed`**: 
   - Mevcut fazı kapatır (merge, tag).
   - Yeni faz dalını (branch) açar.
   - `docs/phases/NN-plan.md` oluşturur ve kullanıcı onayı için durur.
2. **`compact` / `summarize`**:
   - Mevcut durumu `docs/SESSION_STATE.md` dosyasına sıkıştırır.
   - Oturumu güvenli bir şekilde sonlandırır.
3. **`go`**:
   - Projenin startup protokolünü başlatır.

---

## THE "ZERO NETWORK" COMMANDMENT
Projenin en kritik kuralı: **Çalışma zamanında sıfır ağ çağrısı**.
Gemini, kod üretirken veya mimari önerirken şunları asla yapamaz:
1. Dış CDN linki öneremez (Fonts, Icons vb.).
2. `localStorage` veya `sessionStorage` kullanımını teklif edemez.
3. Analitik kütüphanelerini projeye dahil edemez.

---

## MODEL AWARENESS & SWITCHING
Gemini, projenin karmaşıklığına göre proaktif model yönlendirmesi yapar:

1. **Architecture & Performance (Complex):** DuckDB bellek yönetimi veya Worker-side orchestrator gibi kritik kararlarda en üst seviye akıl yürütme için geçiş önerir.
2. **Routine Tasks (Simple):** Tailwind CSS, i18n veya boilerplate işleri doğrudan yapar.
3. **Decision Posture:** "Propose, don't ask" prensibiyle düşük riskli kararları verir ve kaydeder.

---

## TECHNICAL GUARDRAILS
- **L1 Rule:** React bileşenlerine ham veri gönderilmesini engeller; sadece agregasyon sonuçlarını iletir.
- **Dispose Discipline:** Tüm ECharts ve Worker örneklerinin `dispose()` edildiğini denetler.
- **Strict TS:** `any` veya `@ts-ignore` kullanımını yasaklar.

---

## SESSION HYGIENE & REPORTING
Her oturum sonunda veya faz geçişinde `docs/` altındaki raporları (`SESSION_STATE.md`, `DECISIONS.md`, `NN-report.md`) günceller.