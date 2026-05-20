import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getQueryWorker } from '@/engine/worker-client';
import { useDatasetStore } from '@/store/dataset-store';
import { useStorageStore } from '@/store/storage-store';
import { configDb } from '@/persistence/config-db';

/**
 * File picker that hands the selected file to the query worker for
 * in-worker parsing. Supports `.csv`, `.xlsx`, `.xls`.
 */
export function UploadButton(): JSX.Element {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const setStatus = useDatasetStore((s) => s.setStatus);
  const addDataset = useDatasetStore((s) => s.addDataset);
  const setDatasetProfile = useDatasetStore((s) => s.setDatasetProfile);
  const setDashboardName = useDatasetStore((s) => s.setDashboardName);
  const storageStatus = useStorageStore((s) => s.estimate.status);
  const refreshStorage = useStorageStore((s) => s.refresh);
  const [busy, setBusy] = useState(false);

  const blocked = storageStatus === 'block';

  async function handleFiles(list: FileList | null): Promise<void> {
    if (!list || list.length === 0) return;
    const file = list.item(0);
    if (!file) return;

    if (blocked) {
      setStatus({
        kind: 'error',
        message: t('upload.blockedError'),
      });
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setBusy(true);
    setStatus({ kind: 'loading', fileName: file.name });

    try {
      const api = getQueryWorker();
      const preview = await api.loadFile(file);
      addDataset(preview, file.name);

      // Pull any previously-saved dashboard name for this dataset id —
      // datasetIds are deterministic from the file name (Phase 1) so a
      // re-upload of the same file restores the user's chosen label.
      configDb.preferences
        .get(`dashboardName:${preview.datasetId}`)
        .then((pref) => {
          if (pref?.value) setDashboardName(preview.datasetId, pref.value);
        })
        .catch((err: unknown) => {
          console.warn('dashboardName load failed', err);
        });

      // Profile runs in the background — UI stays responsive while it
      // populates. Failure is non-fatal (UI falls back to raw types).
      api
        .profileDataset(preview.datasetId)
        .then((profile) => setDatasetProfile(preview.datasetId, profile))
        .catch((err: unknown) => {
          console.warn('profileDataset failed', err);
        });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatus({ kind: 'error', message });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
      void refreshStorage();
    }
  }

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy || blocked}
        title={blocked ? t('upload.blockedTooltip') : undefined}
        className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md text-white text-xs font-semibold disabled:opacity-50"
        style={{ background: 'var(--color-accent)' }}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden>
          <path
            d="M8 3v10M3 8h10"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        {busy ? t('upload.loading') : t('upload.button')}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        onChange={(e) => {
          void handleFiles(e.target.files);
        }}
        className="hidden"
        aria-label={t('upload.button')}
      />
    </div>
  );
}
