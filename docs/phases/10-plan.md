---
name: Phase 10 — Post-brief Fixes & UX
status: locked — Q1/Q2/Q3 answered, awaiting `go` to start Step 1.1
branch: phase/10-fixes
base: master @ 5e6a1ba (post phase-09-complete)
---

## Resolved questions

- **Q1 = (a):** Sidebar cleanup (Steps 8.1–8.4) and drop zone (Step
  11) ship now — they're cleanups any future design will inherit.
- **Q2 = (a):** Multi-sheet Excel — each sheet owns its own
  dashboard. Switching sheets swaps the active dataset; widgets,
  layouts, and pinned filters persist per-sheet under the same
  `(datasetId, mode)` key already used by the persistence layer.
- **Q3 = deferred:** Picking the new app name parks until later.
  Step 12 stays in the plan, executes only after the user supplies
  the name.

# Phase 10 plan — Post-brief fixes & UX

The brief (Phases 1–8) is complete; Phase 9 (Comparison Mode, D-020)
landed and is tagged. The user opened Phase 10 to absorb a backlog
of fixes and UX work that fell out of the Phase-9 smoke pass and
the user's day-to-day usage.

This is **not in the brief** — every batch needs explicit user sign-off
on direction before code changes.

## Backlog grouped by risk + dependency

### Step 1 — Critical bugs, no UI risk

1.1. **Değer gruplama → "UpgradeError: Not yet support for changing
     primary key" on Apply.** Same root cause family as Phase-9
     follow-up #4 — a Dexie store somewhere is changing keyPath
     without the proper drop-recreate ritual. Reproduce, identify
     which table, apply the same backup→drop→recreate pattern used
     in `config-db.ts` v8–v11.

1.2. **Pasta grafiğinde tarih hâlâ bozuk.** P9 follow-up `7c63af9`
     wired pie segments through `formatAxisLabel`. Either there's a
     path I missed (e.g., legend, tooltip, or the
     buildPieLabelFormatter `{name}` token) or the worker returns a
     date shape the formatter doesn't catch. Test with screenshot
     from user; trace the specific path.

1.3. **Compare-mode bar/line date alignment** (Phase-9 carry-over).
     When groupBy is the compare date column, period A and period B
     dates land on different X axis ticks instead of overlapping.
     Fix: in compare SQL, project a period-relative offset (day-of-
     period / month-of-period / etc.) when groupBy column equals
     compare config's date column. Significant SQL builder change.

### Step 2 — Pasta grafik iyileştirmeleri

2.1. **Limit yoksa tüm değerler.** Currently QueryBuilder defaults
     `limit = DEFAULT_CHART_LIMIT`. Add an explicit "Limitsiz" /
     "Tümü" option that omits the LIMIT clause.

2.2. **İsteğe bağlı toplam veri sayısı (sol üst).** New chart option
     `pieShowTotal: boolean` rendering `Toplam: 12,345` overlay.

### Step 3 — Grafiklerde reload butonu

3.1. **Add reload button to each widget header** that calls
     `worker.invalidateCache(source)` for that widget's spec then
     re-fires the query. Workaround for "bazen grafikler eksik
     yükleniyor".

3.2. **Investigate root cause** of partial-load (separate from
     workaround): widget mounts before worker is ready? Spec changes
     mid-flight? Add diagnostics if needed.

### Step 4 — PDF export Türkçe karakter

4.1. **jsPDF default font lacks ş/ğ/ı/ç** — embed a Turkish-supporting
     TTF (e.g., DejaVuSans, Roboto) at PDF generation time. Lazy-load
     the font binary so it doesn't bloat the main bundle.

### Step 5 — Dashboard isimlendirme

5.1. **Add `dashboardName: string` to dataset state** — input field
     in the header (or sidebar). Default to file basename.

5.2. **Use it in JSON / Excel / PDF export filenames** instead of
     the timestamp-only convention.

5.3. **Surface it in the page header** so the active dashboard is
     identifiable at a glance.

### Step 6 — Değer gruplama UI temizliği

6.1. **"Eşleşmeyen değerler" bölümünü kaldır.** Trivial UI removal
     (likely just a JSX block).

### Step 7 — Data preview UX

7.1. **"Tümünü kaldır" yerine "Tümünü seç/kaldır" kontrolünü
     belirginleştir.** Currently the "Tümünü seç" toggle is in the
     dropdown but if the user accidentally unchecks it, the dropdown
     keeps the same toggle but it's harder to spot. Add a separate
     "Tümünü göster" reset button or rework the toggle.

### Step 8 — Sol menü temizliği (design-blocked, see Q1)

8.1. **Remove "Depolama" sidebar section** — quota panel + clear-all.
     Per D-027 we built this for full-storage UX; user wants it
     gone. Move clear-all elsewhere or drop entirely.

8.2. **Remove FPS / DevPanel.** Currently always-on in dev,
     query-param gated in prod (D-029). User wants the prod overlay
     gone outright; dev-only is fine via env check.

8.3. **Tek modal açık kalsın.** Current behaviour: clicking a
     sidebar button opens its modal but doesn't close any already-
     open one. Wire a `closeAllModals()` ahead of every modal open,
     or move modal state into a single `useUiStore` slot so opening
     a new modal implicitly closes the previous.

8.4. **"Görünüm" → "Tercihler"; theme + locale switchers grouped
     under it.** Section title rename + i18n key update; switchers
     already live next to each other.

### Step 9 — i18n kapsamlı denetim

9.1. **Audit every component for hard-coded TR text.** Track in a
     new `docs/i18n-audit.md` file: file path, hard-coded string,
     proposed key, status (pending / done). Walk the tree in this
     order: `app/`, `components/`, `widgets/`, `features/*/`. Each
     batch closes a sub-section in the audit doc.

9.2. **Yazım denetimi.** While auditing each file, read each TR
     string for typos / register / clarity. Flag suspect ones in
     the audit doc; user resolves wording.

9.3. **Yeterince açıklayıcı mı?** Hard-to-judge — propose tooltips
     / hints where action consequences are non-obvious; user
     reviews per-suggestion.

### Step 10 — Çoklu Excel sayfası (büyük, see Q2)

10.1. **Worker side**: detect xlsx with multiple sheets; load each
      sheet as a separate DuckDB table; return a `sheets: string[]`
      array on the dataset preview.

10.2. **Dataset store**: model a "workbook" parent with N child
      datasets (one per sheet); add an active-sheet selector.

10.3. **UI**: sheet tabs in the dashboard header; switching tab
      swaps the active dataset; widgets / layouts persist per-sheet
      with the same `(datasetId, mode)` key.

10.4. **Open question**: should compare mode's compareConfig live
      per-sheet or per-workbook? Defer until user has tried the
      basic switch.

### Step 11 — Drop-zone giriş ekranı

11.1. **Empty-state (no dataset) screen** — large drop zone in the
      main content area + the existing sidebar Upload button as
      backup. Drag-over visual feedback.

### Step 12 — Yeni uygulama ismi (see Q3)

12.1. User picks the name; we update `package.json`, `index.html`
      title, header text, README references.

### Step 13 — Yeni ara yüz tasarımı (deferred)

13.1. User will share design later. Steps 5, 7, 8, 11 may need
      revisiting once the design lands.

---

## Locked sequencing (Q1 = a, Q2 = a, Q3 = deferred)

1. **Step 1.1** UpgradeError on Apply (Dexie blocker)
2. **Step 1.2** Pasta tarih (close-out from Phase 9 follow-up)
3. **Step 6** Değer gruplama "eşleşmeyen değerler" kaldır
4. **Step 8.1** Depolama paneli kaldır (sidebar)
5. **Step 8.2** Sağ üst FPS / DevPanel overlay kaldır
6. **Step 8.3** Tek modal kuralı (yeni modal açılınca öncekini kapat)
7. **Step 8.4** "Görünüm" → "Tercihler" başlık değişimi
8. **Step 5**  Dashboard isimlendirme (header + export filename)
9. **Step 2**  Pasta — limitsiz seçeneği + toplam veri sayısı opsiyonu
10. **Step 3** Grafiklerde reload butonu + investigate root cause
11. **Step 1.3** Compare bar/line tarih hizalama (period-relative offset)
12. **Step 4** PDF export Türkçe karakter (font embed)
13. **Step 7** Data preview "tümü kaldır" UX
14. **Step 11** Giriş ekranına drop zone
15. **Step 9** i18n kapsamlı denetim — `docs/i18n-audit.md` ile takip
16. **Step 10** Çoklu Excel sayfası (per-sheet dashboards, Q2 = a)
17. **Step 12** Yeni uygulama ismi (kullanıcı ismi getirince)

Each step lands as one or more focused commits per the brief's 8.3
discipline. Phase gates only at the end (full report + tag).

## Definition of done for Phase 10

- All confirmed steps green (tsc 0, vitest passing, eslint 0,
  build ok).
- `docs/i18n-audit.md` populated for the files we touched.
- Each step landed in its own commit per the brief's commit
  discipline.
- Phase 10 report written + tagged `phase-10-complete`.
