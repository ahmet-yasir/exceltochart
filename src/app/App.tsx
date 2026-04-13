import { UploadButton } from '@/features/upload/UploadButton';
import { BasicTable } from '@/components/BasicTable';
import { useDatasetStore } from '@/store/dataset-store';

/**
 * Phase 1 shell: upload a file, show parsing status, render a
 * non-virtualized preview of the first 100 rows.
 */
export function App(): JSX.Element {
  const status = useDatasetStore((s) => s.status);

  return (
    <div className="min-h-screen p-6 max-w-6xl mx-auto">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">exceltochats</h1>
        <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
          Privacy-first BI — your data never leaves this browser.
        </p>
      </header>

      <section className="mb-6 flex items-center gap-4">
        <UploadButton />
        {status.kind === 'loading' && (
          <div className="flex items-center gap-2">
            <div className="spinner" aria-hidden />
            <span
              className="text-sm"
              style={{ color: 'var(--color-muted)' }}
            >
              Parsing {status.fileName}…
            </span>
          </div>
        )}
        {status.kind === 'error' && (
          <span
            className="text-sm"
            style={{ color: 'var(--color-danger)' }}
            role="alert"
          >
            {status.message}
          </span>
        )}
      </section>

      <section>
        {status.kind === 'ready' && <BasicTable preview={status.preview} />}
        {status.kind === 'idle' && (
          <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
            Upload a CSV or XLSX file to get started.
          </p>
        )}
      </section>
    </div>
  );
}
