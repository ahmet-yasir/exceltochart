import { useEffect } from 'react';
import { useStorageStore } from '@/store/storage-store';
import { formatBytes } from '@/lib/storage-estimate';
import { useDatasetStore } from '@/store/dataset-store';
import { clearAllStorage } from '@/lib/clear-all';

/**
 * Sidebar panel: storage usage bar + a "Tüm verileri temizle" button.
 *
 * Refreshes on mount and after every dataset add/remove (mounted under
 * the Sidebar, so it sees the same datasets the user is interacting
 * with).
 *
 * Bar color follows the threshold status:
 *   ok    → accent
 *   warn  → warning
 *   block → danger
 */
export function StorageQuotaPanel(): JSX.Element {
  const estimate = useStorageStore((s) => s.estimate);
  const refresh = useStorageStore((s) => s.refresh);
  const datasetCount = useDatasetStore((s) => s.datasets.size);

  useEffect(() => {
    void refresh();
  }, [datasetCount, refresh]);

  const ratio = estimate.usageRatio;
  const pct = ratio == null ? null : Math.min(100, Math.round(ratio * 100));

  let barColor = 'var(--color-accent)';
  let label = 'Boş alan yeterli';
  if (estimate.status === 'block') {
    barColor = 'var(--color-danger)';
    label = 'Alan dolu — yeni dosya yüklenemez';
  } else if (estimate.status === 'warn') {
    barColor = 'var(--color-warning, #d97706)';
    label = 'Alan azalıyor — temizlemeyi düşünün';
  } else if (estimate.status === 'unknown') {
    label = 'Alan kullanımı bilinmiyor';
  }

  return (
    <div className="flex flex-col gap-2 px-1">
      <div className="text-xs" style={{ color: 'var(--color-fg)' }}>
        {label}
      </div>
      <div
        className="relative h-2 rounded overflow-hidden"
        role="progressbar"
        aria-label="Tarayıcı depolama kullanımı"
        aria-valuemin={0}
        aria-valuemax={100}
        {...(pct != null ? { 'aria-valuenow': pct } : {})}
        style={{ background: 'var(--color-border)' }}
      >
        {pct != null && (
          <div
            className="absolute inset-y-0 left-0 transition-[width]"
            style={{ width: `${pct}%`, background: barColor }}
          />
        )}
      </div>
      <div
        className="text-[11px] flex justify-between"
        style={{ color: 'var(--color-muted)' }}
      >
        <span>
          {formatBytes(estimate.usageBytes)} / {formatBytes(estimate.quotaBytes)}
        </span>
        {pct != null && <span>%{pct}</span>}
      </div>
      {datasetCount > 0 && (
        <button
          type="button"
          onClick={() => {
            if (
              window.confirm(
                'Tüm veri setleri ve panel ayarları silinecek. Devam edilsin mi?',
              )
            ) {
              void clearAllStorage().then(() => refresh());
            }
          }}
          className="self-start text-[11px] underline"
          style={{ color: 'var(--color-danger)' }}
        >
          Tüm verileri temizle
        </button>
      )}
    </div>
  );
}

