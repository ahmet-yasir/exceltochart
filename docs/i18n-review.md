# Comprehensive i18n Review Checklist

Bu dosya, uygulamadaki dil değiştirme özelliğinin her yere etki edip etmediğini, Türkçe dil desteklerinde ve yazım kurallarında hata olup olmadığını, metinlerin yeterince açıklayıcı olup olmadığını kontrol etmek için oluşturulmuştur.

Dosyalar mantıksal gruplara ayrılmıştır. Kontroller tamamlandıkça yanlarındaki kutucuklar işaretlenecek ve "Notlar" sütununa gerekli açıklamalar girilecektir.

## Kapsam
- **Dil Değişimi:** Kullanıcının gördüğü tüm metinlerin (`t()` fonksiyonu) üzerinden geçirilip geçirilmediği.
- **Yazım ve Dilbilgisi:** Türkçe (ve İngilizce) çevirilerin doğruluğu, yazım hatalarının kontrolü.
- **Açıklayıcılık:** Kullanıcıya gösterilen uyarı, mesaj ve etiketlerin yeterince anlaşılır olması.
- **Arayüz Uyumu:** Metinlerin her duruma (uzun/kısa haller, çeşitli cihaz ekranları) uygun olup olmadığı.

---

## 1. App Shell & Navigation
| Durum | Dosya | Notlar / Bulgular |
|---|---|---|
| [x] | `src/app/App.tsx` | "Data Preview" ve "vs" metinleri çevrildi. `dataTable.previewTitle` eklendi. |
| [x] | `src/components/LanguageSwitcher.tsx` | Tamamen uyumlu. |
| [x] | `src/components/ModeToggle.tsx` | Tamamen uyumlu. |
| [x] | `src/components/PrivacyIndicator.tsx` | Tamamen uyumlu. |
| [x] | `src/components/PrivacyModal.tsx` | Tamamen uyumlu. |
| [x] | `src/components/Sidebar.tsx` | Panel aç/kapat aria-labelları `sidebar.open` / `sidebar.close` ile güncellendi. |
| [x] | `src/components/StorageQuotaPanel.tsx` | Tamamen uyumlu. |
| [x] | `src/components/ThemeSwitcher.tsx` | Tamamen uyumlu. |
| [x] | `src/components/DevPanel.tsx` | Dev-only component, kapsam dışı. |

## 2. Dashboard & Widgets
| Durum | Dosya | Notlar / Bulgular |
|---|---|---|
| [x] | `src/features/dashboard/DashboardGrid.tsx` | Tamamen uyumlu (Görsel metin yok). |
| [x] | `src/features/dashboard/Widget.tsx` | Tamamen uyumlu. |
| [x] | `src/widgets/BarChart.tsx` | Tamamen uyumlu. |
| [x] | `src/widgets/CompareTableWidget.tsx` | Tamamen uyumlu. |
| [x] | `src/widgets/DataTable.tsx` | Tamamen uyumlu. |
| [x] | `src/widgets/KpiCard.tsx` | `common.noData` çevirisi ile düzeltildi ve locale dosyalarına işlendi. |
| [x] | `src/widgets/LineChart.tsx` | Tamamen uyumlu. |
| [x] | `src/widgets/PieChart.tsx` | Tamamen uyumlu. |
| [x] | `src/widgets/ReloadButton.tsx` | Tamamen uyumlu. |
| [x] | `src/widgets/WidgetContainer.tsx` | Tamamen uyumlu. |

## 3. Filters
| Durum | Dosya | Notlar / Bulgular |
|---|---|---|
| [x] | `src/features/filters/FilterBar.tsx` | Tamamen uyumlu. |
| [x] | `src/features/filters/FilterChip.tsx` | Tamamen uyumlu. |
| [x] | `src/features/filters/column-types.ts` | Tamamen uyumlu. |
| [x] | `src/features/filters/pinned/DateSlot.tsx` | Tamamen uyumlu. |
| [x] | `src/features/filters/pinned/NumericSlot.tsx` | Tamamen uyumlu. |
| [x] | `src/features/filters/pinned/PinnedFilterBar.tsx` | Tamamen uyumlu. |
| [x] | `src/features/filters/pinned/TextSlot.tsx` | Tamamen uyumlu. |
| [x] | `src/features/filters/pinned/ManagePinnedFiltersButton.tsx` | Tamamen uyumlu. |
| [x] | `src/features/filters/pinned/ManagePinnedFiltersModal.tsx` | Tamamen uyumlu. |

## 4. Settings & Modals
| Durum | Dosya | Notlar / Bulgular |
|---|---|---|
| [x] | `src/features/column-settings/ColumnMatchCheckButton.tsx` | Tamamen uyumlu. |
| [x] | `src/features/column-settings/ColumnSettingsButton.tsx` | Tamamen uyumlu. |
| [x] | `src/features/column-settings/ColumnSettingsModal.tsx` | Tamamen uyumlu. |
| [x] | `src/features/query-builder/QueryBuilderModal.tsx` | Tamamen uyumlu. |
| [x] | `src/features/query-builder/WidgetSettingsModal.tsx` | Tamamen uyumlu. |
| [x] | `src/features/value-groupings/BinEditor.tsx` | Tamamen uyumlu. |
| [x] | `src/features/value-groupings/MapEditor.tsx` | Tamamen uyumlu. |
| [x] | `src/features/value-groupings/ValueGroupingsButton.tsx` | Tamamen uyumlu. |
| [x] | `src/features/value-groupings/ValueGroupingsModal.tsx` | Tamamen uyumlu. |

## 5. Data Operations & Export
| Durum | Dosya | Notlar / Bulgular |
|---|---|---|
| [x] | `src/features/export/ChartExportButton.tsx` | Tamamen uyumlu. |
| [x] | `src/features/export/DashboardPdfButton.tsx` | Tamamen uyumlu. |
| [x] | `src/features/export/ExcelExportButton.tsx` | Tamamen uyumlu. |
| [x] | `src/features/save-load/ImportReviewModal.tsx` | Tamamen uyumlu. |
| [x] | `src/features/save-load/SaveLoadButtons.tsx` | Tamamen uyumlu. (Sabit dizeler kaldırıldı) |
| [x] | `src/features/upload/UploadButton.tsx` | Tamamen uyumlu. |
| [x] | `src/features/upload/UploadDropZone.tsx` | Tamamen uyumlu. |

## 6. Compare Feature
| Durum | Dosya | Notlar / Bulgular |
|---|---|---|
| [x] | `src/features/compare/CompareConfigPanel.tsx` | Tamamen uyumlu. |
| [x] | `src/features/compare/CompareEmptyHint.tsx` | Tamamen uyumlu. |

## 7. Engine & Core (Görünür Metin Kontrolü)
| Durum | Dosya | Notlar / Bulgular |
|---|---|---|
| [x] | `src/engine/build-export-workbook.ts` | Tamamen uyumlu. (i18n sözlüğü ExportRequest üzerinden aktarıldı) |
| [x] | `src/engine/widget-spec.ts` | Tamamen uyumlu. |
| [x] | `src/i18n/locales/tr/common.json` | Tamamen uyumlu. (Geçerli JSON) |
| [x] | `src/i18n/locales/en/common.json` | Tamamen uyumlu. (Geçerli JSON) |

---

## Genel Çeviri ve Kalite Değerlendirmesi
- Türkçe dilbilgisi hataları
- Teknik terimlerin kullanımındaki tutarlılık
- İngilizce ve Türkçe metinlerin uzunluk farklılıklarının UI'ı bozup bozmadığı
