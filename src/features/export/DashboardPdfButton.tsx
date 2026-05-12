import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useDatasetStore, effectiveDashboardName } from '@/store/dataset-store';
import { sanitizeFileName } from '@/lib/sanitize-filename';
import type { FilterExpression } from '@/types/query';
import { listCharts } from './chart-registry';

/**
 * Whole-dashboard PDF export. Lazy-loads `jspdf` (D-021) so it stays out
 * of the initial bundle. Layout (D-024): A4 landscape, page 1 = cover
 * with dataset name + active filter chips, then one chart per page.
 *
 * Charts are snapshotted via ECharts `getDataURL({ pixelRatio: 1.5 })` —
 * the same path as `ChartExportButton`, but downscaled relative to the
 * standalone PNG (2×) so a 12-widget dashboard doesn't produce a 30 MB
 * PDF. `html2canvas` is forbidden by the brief.
 */
const PIXEL_RATIO = 1.5;
const A4_LANDSCAPE_W_MM = 297;
const A4_LANDSCAPE_H_MM = 210;
const PAGE_PADDING_MM = 12;

export function DashboardPdfButton(): JSX.Element | null {
  const { t, i18n } = useTranslation();
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const filters = useDatasetStore((s) => s.filters);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entry = activeId ? datasets.get(activeId) : undefined;
  if (!entry || !activeId) return null;

  async function handleClick(): Promise<void> {
    if (!entry || !activeId) return;
    setError(null);
    const charts = listCharts();
    if (charts.length === 0) {
      setError(t('export.pdf.noCharts'));
      return;
    }
    setBusy(true);
    try {
      const bg = readThemeBackground();
      const fg = readThemeForeground();

      // Snapshot every chart up-front so the PDF library doesn't need to
      // wait on the DOM between addImage calls.
      const snapshots = charts.flatMap((c) => {
        const inst = c.getInstance();
        if (!inst) return [];
        const dataUrl = inst.getDataURL({
          type: 'png',
          pixelRatio: PIXEL_RATIO,
          backgroundColor: bg,
        });
        const opt = inst.getOption() as { width?: number; height?: number };
        const w = opt.width ?? inst.getWidth();
        const h = opt.height ?? inst.getHeight();
        return [{ title: c.title, dataUrl, w, h }];
      });

      if (snapshots.length === 0) {
        setError(t('export.pdf.notReady'));
        return;
      }

      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      drawCoverPage(doc, {
        // Cover page shows the user-chosen dashboard label so a re-imported
        // file with a custom name reads sensibly. Falls back to the file
        // basename via effectiveDashboardName.
        fileName: effectiveDashboardName(entry),
        rowCount: entry.rowCount,
        chartCount: snapshots.length,
        filters,
        bg,
        fg,
        t,
        dateLocale: i18n.language === 'tr' ? 'tr-TR' : 'en-US',
      });

      for (const snap of snapshots) {
        doc.addPage();
        drawChartPage(doc, snap, { bg, fg });
      }

      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const base = sanitizeFileName(effectiveDashboardName(entry)) || 'dashboard';
      doc.save(`${base}-${stamp}.pdf`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('export.unknownError');
      setError(t('export.pdf.failed', { message: msg }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        disabled={busy}
        className="text-xs px-3 py-2 rounded hover:opacity-80 text-left disabled:opacity-50"
        style={{
          color: 'var(--color-accent)',
          border: '1px dashed var(--color-accent)',
        }}
      >
        {busy ? t('export.pdf.busy') : t('export.pdf.label')}
      </button>
      {error && (
        <span
          className="text-[11px] px-1"
          style={{ color: 'var(--color-danger, #ef4444)' }}
          role="alert"
        >
          {error}
        </span>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// PDF rendering
// ---------------------------------------------------------------------------

type CoverInput = {
  fileName: string;
  rowCount: number;
  chartCount: number;
  filters: FilterExpression[];
  bg: string;
  fg: string;
  t: TFunction;
  /** BCP-47 tag for `Date.toLocaleString`, derived from the active i18n locale. */
  dateLocale: string;
};

type ChartSnapshot = {
  title: string;
  dataUrl: string;
  w: number;
  h: number;
};

type Theme = { bg: string; fg: string };

// Use loose typing for the jspdf instance to avoid a dynamic-import-only
// Jspdf type leaking into our hot path. The methods we call are stable.
type Doc = {
  setFillColor: (r: number, g: number, b: number) => Doc;
  rect: (x: number, y: number, w: number, h: number, style: string) => Doc;
  setTextColor: (r: number, g: number, b: number) => Doc;
  setFontSize: (n: number) => Doc;
  setFont: (family: string, style?: string) => Doc;
  text: (text: string | string[], x: number, y: number) => Doc;
  splitTextToSize: (text: string, maxWidth: number) => string[];
  addImage: (
    data: string,
    fmt: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => Doc;
  internal: { pageSize: { getWidth(): number; getHeight(): number } };
};

function drawCoverPage(doc: Doc, input: CoverInput): void {
  const { fileName, rowCount, chartCount, filters, bg, fg, t, dateLocale } =
    input;
  paintBackground(doc, bg);
  const fgRgb = hexToRgb(fg);
  doc.setTextColor(fgRgb.r, fgRgb.g, fgRgb.b);

  const pageW = doc.internal.pageSize.getWidth();
  let y = PAGE_PADDING_MM + 8;

  doc.setFontSize(22).setFont('helvetica', 'bold');
  doc.text(t('export.pdf.cover.title'), PAGE_PADDING_MM, y);
  y += 12;

  doc.setFontSize(11).setFont('helvetica', 'normal');
  doc.text(
    t('export.pdf.cover.source', { name: fileName }),
    PAGE_PADDING_MM,
    y,
  );
  y += 6;
  doc.text(
    t('export.pdf.cover.summary', {
      rows: rowCount.toLocaleString(),
      charts: chartCount,
    }),
    PAGE_PADDING_MM,
    y,
  );
  y += 6;
  doc.text(
    t('export.pdf.cover.generated', {
      datetime: new Date().toLocaleString(dateLocale),
    }),
    PAGE_PADDING_MM,
    y,
  );
  y += 12;

  doc.setFontSize(13).setFont('helvetica', 'bold');
  doc.text(t('export.pdf.cover.filtersHeader'), PAGE_PADDING_MM, y);
  y += 8;

  doc.setFontSize(10).setFont('helvetica', 'normal');
  if (filters.length === 0) {
    doc.text(t('export.pdf.cover.noFilters'), PAGE_PADDING_MM, y);
  } else {
    const maxWidth = pageW - PAGE_PADDING_MM * 2;
    for (const f of filters) {
      const line = formatFilter(f);
      const wrapped = doc.splitTextToSize(`• ${line}`, maxWidth);
      doc.text(wrapped, PAGE_PADDING_MM, y);
      y += 5 * wrapped.length;
      if (y > A4_LANDSCAPE_H_MM - PAGE_PADDING_MM) break;
    }
  }
}

function drawChartPage(
  doc: Doc,
  snap: ChartSnapshot,
  theme: Theme,
): void {
  paintBackground(doc, theme.bg);
  const fgRgb = hexToRgb(theme.fg);
  doc.setTextColor(fgRgb.r, fgRgb.g, fgRgb.b);

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  doc.setFontSize(14).setFont('helvetica', 'bold');
  const titleLines = doc.splitTextToSize(
    snap.title,
    pageW - PAGE_PADDING_MM * 2,
  );
  doc.text(titleLines, PAGE_PADDING_MM, PAGE_PADDING_MM + 4);

  const titleHeight = titleLines.length * 6;
  const top = PAGE_PADDING_MM + titleHeight + 4;
  const availW = pageW - PAGE_PADDING_MM * 2;
  const availH = pageH - top - PAGE_PADDING_MM;
  const aspect = snap.w > 0 && snap.h > 0 ? snap.w / snap.h : 16 / 9;

  let drawW = availW;
  let drawH = availW / aspect;
  if (drawH > availH) {
    drawH = availH;
    drawW = availH * aspect;
  }
  const x = PAGE_PADDING_MM + (availW - drawW) / 2;
  const y = top + (availH - drawH) / 2;
  doc.addImage(snap.dataUrl, 'PNG', x, y, drawW, drawH);
}

function paintBackground(doc: Doc, bg: string): void {
  const { r, g, b } = hexToRgb(bg);
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, A4_LANDSCAPE_W_MM, A4_LANDSCAPE_H_MM, 'F');
}

function formatFilter(f: FilterExpression): string {
  const v = Array.isArray(f.value)
    ? f.value.map(String).join(', ')
    : String(f.value);
  return `${f.column} ${f.operator} ${v}`;
}

// ---------------------------------------------------------------------------
// Theme color helpers (CSS variable readback at click time)
// ---------------------------------------------------------------------------

function readThemeBackground(): string {
  return readCssVar('--color-bg', '#ffffff');
}

function readThemeForeground(): string {
  return readCssVar('--color-fg', '#111111');
}

function readCssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return v.length > 0 ? v : fallback;
}

/**
 * Convert a CSS color (#rgb, #rrggbb, or rgb(r, g, b)) to a numeric triple.
 * Returns black on parse failure — better than throwing inside the export
 * happy path.
 */
function hexToRgb(input: string): { r: number; g: number; b: number } {
  const s = input.trim();
  if (s.startsWith('#')) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return {
        r: parseInt(hex[0]! + hex[0]!, 16),
        g: parseInt(hex[1]! + hex[1]!, 16),
        b: parseInt(hex[2]! + hex[2]!, 16),
      };
    }
    if (hex.length === 6) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16),
      };
    }
  }
  const rgb = s.match(/rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (rgb) {
    return {
      r: Number(rgb[1]),
      g: Number(rgb[2]),
      b: Number(rgb[3]),
    };
  }
  return { r: 0, g: 0, b: 0 };
}
