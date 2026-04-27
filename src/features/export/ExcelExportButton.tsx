import { useState } from 'react';
import { useDatasetStore } from '@/store/dataset-store';
import { getQueryWorker } from '@/engine/worker-client';
import type { ExportRequest } from '@/types/query';

/**
 * Excel export trigger. Two visual variants:
 *  - `sidebar`  — full-width dashed button, inline error message.
 *  - `compact`  — chip-sized button for placement in widget title bars
 *                 (errors fall back to `window.alert`).
 *
 * Both variants do the same thing: probe row count, gate above 1M (D-023),
 * confirm above 500k, then download a worker-built XLSX of the active
 * dataset under the current global filters with value transforms applied.
 */
type Variant = 'sidebar' | 'compact';

const WARN_THRESHOLD = 500_000;
const HARD_LIMIT = 1_000_000;

export function ExcelExportButton({
  variant = 'sidebar',
}: {
  variant?: Variant;
}): JSX.Element | null {
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const filters = useDatasetStore((s) => s.filters);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entry = activeId ? datasets.get(activeId) : undefined;
  if (!entry || !activeId) return null;

  async function runExport(): Promise<void> {
    if (!entry || !activeId) return;
    setError(null);
    setBusy(true);
    try {
      const transforms = entry.valueGroupings;
      const req: ExportRequest = {
        datasetId: activeId,
        filters,
        ...(transforms && Object.keys(transforms).length > 0
          ? { transforms }
          : {}),
      };

      const api = getQueryWorker();
      const { rowCount } = await api.getExportRowCount(req);

      if (rowCount === 0) {
        showError('Aktarılacak satır yok.');
        return;
      }
      if (rowCount > HARD_LIMIT) {
        showError(
          `Çok fazla satır (${rowCount.toLocaleString()}). Excel sınırı: ${HARD_LIMIT.toLocaleString()}. Filtreleri daraltın.`,
        );
        return;
      }
      if (rowCount > WARN_THRESHOLD) {
        const ok = window.confirm(
          `Bu dosyada ${rowCount.toLocaleString()} satır var. Excel'e aktarma sırasında tarayıcı kısa süreliğine donabilir. Devam edilsin mi?`,
        );
        if (!ok) return;
      }

      const { buffer } = await api.exportFilteredRows(req);
      triggerDownload(buffer, entry.fileName);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bilinmeyen hata.';
      showError(`Excel'e aktarma başarısız: ${msg}`);
    } finally {
      setBusy(false);
    }
  }

  function showError(msg: string): void {
    if (variant === 'compact') {
      // Compact variant has no inline space for an error message.
      window.alert(msg);
    } else {
      setError(msg);
    }
  }

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={() => void runExport()}
        disabled={busy}
        className="text-xs px-2 py-0.5 rounded hover:opacity-80 flex items-center gap-1 disabled:opacity-50"
        style={{
          color: 'var(--color-muted)',
          border: '1px solid var(--color-border)',
          background: 'var(--color-bg)',
        }}
        title="Filtrelenmiş veriyi Excel'e aktar"
      >
        {busy ? '…' : 'Excel'}
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void runExport()}
        disabled={busy}
        className="text-xs px-3 py-2 rounded hover:opacity-80 text-left disabled:opacity-50"
        style={{
          color: 'var(--color-accent)',
          border: '1px dashed var(--color-accent)',
        }}
      >
        {busy ? 'Aktarılıyor…' : "Excel'e aktar (.xlsx)"}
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

function triggerDownload(buffer: ArrayBuffer, sourceFileName: string): void {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  const base = sourceFileName.replace(/\.[^.]+$/, '') || 'dashboard';
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${base}-filtered-${stamp}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
