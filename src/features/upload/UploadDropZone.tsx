import { useRef, useState, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getQueryWorker } from '@/engine/worker-client';
import { useDatasetStore } from '@/store/dataset-store';
import { useStorageStore } from '@/store/storage-store';
import { configDb } from '@/persistence/config-db';

const ACCEPTED_EXTENSIONS = ['.csv', '.xlsx', '.xls'];

function isAcceptedFile(file: File): boolean {
  const name = file.name.toLowerCase();
  return ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext));
}

/**
 * Empty-state landing surface: large drop zone in the main content
 * area when no dataset is loaded yet. Mirrors UploadButton's logic
 * (same worker call, same fall-through profiling + dashboardName
 * rehydration) but routed through a drag-and-drop affordance that
 * the user requested in Phase 10 step 11.
 *
 * Falling back: a click on the zone opens the native file picker, so
 * the experience also works on inputs without drag support.
 */
export function UploadDropZone(): JSX.Element {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const setStatus = useDatasetStore((s) => s.setStatus);
  const addDataset = useDatasetStore((s) => s.addDataset);
  const setDatasetProfile = useDatasetStore((s) => s.setDatasetProfile);
  const setDashboardName = useDatasetStore((s) => s.setDashboardName);
  const storageStatus = useStorageStore((s) => s.estimate.status);
  const refreshStorage = useStorageStore((s) => s.refresh);

  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const blocked = storageStatus === 'block';

  async function handleFiles(list: FileList | null): Promise<void> {
    if (!list || list.length === 0) return;
    const file = list.item(0);
    if (!file) return;
    if (!isAcceptedFile(file)) {
      setStatus({
        kind: 'error',
        message: `Desteklenmeyen dosya: ${file.name}. CSV / XLSX gerekli.`,
      });
      return;
    }
    if (blocked) {
      setStatus({ kind: 'error', message: t('upload.blockedError') });
      return;
    }

    setBusy(true);
    setStatus({ kind: 'loading', fileName: file.name });
    try {
      const api = getQueryWorker();
      const preview = await api.loadFile(file);
      addDataset(preview, file.name);

      // Rehydrate any previously-saved dashboard label for this id.
      configDb.preferences
        .get(`dashboardName:${preview.datasetId}`)
        .then((pref) => {
          if (pref?.value) setDashboardName(preview.datasetId, pref.value);
        })
        .catch((err: unknown) => {
          console.warn('dashboardName load failed', err);
        });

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

  function handleDragOver(e: DragEvent<HTMLDivElement>): void {
    e.preventDefault();
    if (!dragOver) setDragOver(true);
  }

  function handleDragLeave(e: DragEvent<HTMLDivElement>): void {
    // Only clear when the drag actually leaves the zone (not when it
    // moves over child elements).
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragOver(false);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>): void {
    e.preventDefault();
    setDragOver(false);
    void handleFiles(e.dataTransfer.files);
  }

  const borderColor = dragOver
    ? 'var(--color-accent)'
    : 'var(--color-border)';
  const bg = dragOver
    ? 'color-mix(in srgb, var(--color-accent) 8%, transparent)'
    : 'transparent';

  return (
    <section
      className="flex items-center justify-center"
      style={{ minHeight: '60vh' }}
    >
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => !busy && !blocked && inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!busy && !blocked) inputRef.current?.click();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label="Dosya sürükle veya tıklayarak seç"
        className="flex flex-col items-center justify-center gap-3 px-10 py-12 rounded-2xl transition-colors cursor-pointer focus:outline-none focus:ring-2"
        style={{
          minWidth: '320px',
          maxWidth: '520px',
          border: `2px dashed ${borderColor}`,
          background: bg,
          color: 'var(--color-fg)',
          opacity: blocked ? 0.6 : 1,
        }}
      >
        {/* Cloud / arrow glyph */}
        <svg
          width="48"
          height="48"
          viewBox="0 0 48 48"
          fill="none"
          aria-hidden
          style={{ color: 'var(--color-accent)' }}
        >
          <path
            d="M24 30V14m0 0l-7 7m7-7l7 7"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10 32a6 6 0 0 1 1.5-11.85A10 10 0 0 1 32 18.2 7 7 0 0 1 36 32H10z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>

        <div className="text-base font-semibold text-center">
          {busy
            ? t('upload.loading')
            : blocked
              ? t('upload.blockedTooltip')
              : 'Başlamak için dosyayı buraya sürükleyin'}
        </div>
        <div
          className="text-xs text-center"
          style={{ color: 'var(--color-muted)' }}
        >
          veya tıklayarak seçin — CSV / XLSX desteklenir
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={(e) => void handleFiles(e.target.files)}
          className="hidden"
          aria-hidden
        />
      </div>
    </section>
  );
}
