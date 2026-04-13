import { useRef, useState } from 'react';
import { getQueryWorker } from '@/engine/worker-client';
import { useDatasetStore } from '@/store/dataset-store';

/**
 * File picker that hands the selected file to the query worker for
 * in-worker parsing. Supports `.csv`, `.xlsx`, `.xls`.
 */
export function UploadButton(): JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);
  const setStatus = useDatasetStore((s) => s.setStatus);
  const addDataset = useDatasetStore((s) => s.addDataset);
  const [busy, setBusy] = useState(false);

  async function handleFiles(list: FileList | null): Promise<void> {
    if (!list || list.length === 0) return;
    const file = list.item(0);
    if (!file) return;

    setBusy(true);
    setStatus({ kind: 'loading', fileName: file.name });

    try {
      const api = getQueryWorker();
      const preview = await api.loadFile(file);
      addDataset(preview, file.name);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatus({ kind: 'error', message });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className="px-4 py-2 rounded-md text-white font-medium disabled:opacity-50"
        style={{ background: 'var(--color-accent)' }}
      >
        {busy ? 'Loading…' : 'Upload CSV or XLSX'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx,.xls"
        onChange={(e) => {
          void handleFiles(e.target.files);
        }}
        className="hidden"
        aria-label="Upload data file"
      />
    </div>
  );
}
