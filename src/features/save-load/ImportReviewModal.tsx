import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ColumnMeta } from '@/types/dataset';
import type { DashboardConfig } from '@/types/dashboard-config';
import { planImport, type ColumnResolution } from './import-config';
import { performImport } from './apply';

type Props = {
  open: boolean;
  onClose: () => void;
  config: DashboardConfig;
  targetDatasetId: string;
  currentColumns: ColumnMeta[];
  onImported: () => void;
};

type ReviewDecision =
  | { kind: 'map'; to: string }
  | { kind: 'skip' };

/**
 * Import review UI: lists every column that was referenced in the
 * exported config but does not exist verbatim in the current dataset,
 * and lets the user pick a mapping or skip. Auto-resolved columns are
 * shown as a short summary only.
 *
 * Per D-022, every missing column requires an explicit decision —
 * there is no "auto-apply high-confidence matches" path.
 */
export function ImportReviewModal({
  open,
  onClose,
  config,
  targetDatasetId,
  currentColumns,
  onImported,
}: Props): JSX.Element | null {
  const plan = useMemo(
    () => planImport(config, currentColumns),
    [config, currentColumns],
  );

  // Initial decisions: the best candidate pre-selected when available,
  // otherwise "pending" (empty dropdown) so the user must pick.
  const [decisions, setDecisions] = useState<Record<string, ReviewDecision>>(
    () => {
      const out: Record<string, ReviewDecision> = {};
      for (const item of plan.needsReview) {
        const first = item.candidates[0];
        if (first) out[item.source.name] = { kind: 'map', to: first.column.name };
      }
      return out;
    },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function setDecision(from: string, next: ReviewDecision): void {
    setDecisions((prev) => ({ ...prev, [from]: next }));
  }

  const pending = plan.needsReview.filter(
    (item) => !decisions[item.source.name],
  );
  const canApply = pending.length === 0 && !busy;

  async function handleApply(): Promise<void> {
    const resolutions: ColumnResolution[] = [...plan.autoResolved];
    for (const item of plan.needsReview) {
      const d = decisions[item.source.name];
      if (!d) continue; // pending; handled by canApply gate
      if (d.kind === 'skip') {
        resolutions.push({ kind: 'skip', from: item.source.name });
      } else {
        resolutions.push({
          kind: 'map',
          from: item.source.name,
          to: d.to,
        });
      }
    }
    setBusy(true);
    setError(null);
    try {
      await performImport(targetDatasetId, config, resolutions);
      onImported();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bilinmeyen hata.';
      setError(`İçe aktarma başarısız: ${msg}`);
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.45)' }}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-lg shadow-xl"
        style={{
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
        }}
      >
        <header
          className="px-5 py-3 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <h2
            className="text-base font-semibold"
            style={{ color: 'var(--color-fg)' }}
          >
            Pano içe aktarılıyor
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-2 py-1 rounded hover:opacity-80"
            style={{ color: 'var(--color-muted)' }}
          >
            Kapat
          </button>
        </header>

        <div className="p-5 flex flex-col gap-4">
          <p className="text-xs" style={{ color: 'var(--color-muted)' }}>
            Dosyanın dışa aktarıldığı veri kümesi: <strong>{config.sourceColumns.length}</strong> kolon.
            Mevcut veri kümesi: <strong>{currentColumns.length}</strong> kolon.
            Otomatik eşleşen: <strong>{plan.autoResolved.length}</strong>.
            Karar bekleyen: <strong>{plan.needsReview.length}</strong>.
          </p>

          {plan.needsReview.length === 0 && (
            <div
              className="text-xs p-3 rounded"
              style={{
                background: 'var(--color-surface)',
                color: 'var(--color-fg)',
              }}
            >
              Tüm kolonlar birebir eşleşti. İçe aktarmak için "Uygula" tıklayın.
            </div>
          )}

          {plan.needsReview.length > 0 && (
            <div className="flex flex-col gap-3">
              <div className="text-xs font-medium" style={{ color: 'var(--color-fg)' }}>
                Eksik kolonlar — her biri için bir eşleşme seçin ya da atlayın.
                Atlanan kolonlara bağımlı widget'lar içe aktarılmayacak.
              </div>
              {plan.needsReview.map((item) => {
                const decision = decisions[item.source.name];
                return (
                  <div
                    key={item.source.name}
                    className="p-3 rounded flex flex-col gap-2"
                    style={{
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium" style={{ color: 'var(--color-fg)' }}>
                        {item.source.name}
                        <span
                          className="ml-2 text-[11px] font-normal"
                          style={{ color: 'var(--color-muted)' }}
                        >
                          ({item.source.sqlType})
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        className="text-xs flex items-center gap-1"
                        style={{ color: 'var(--color-fg)' }}
                      >
                        <input
                          type="radio"
                          name={`decision-${item.source.name}`}
                          checked={decision?.kind === 'map'}
                          onChange={() => {
                            const first = item.candidates[0];
                            setDecision(item.source.name, {
                              kind: 'map',
                              to: first?.column.name ?? '',
                            });
                          }}
                        />
                        Eşle:
                      </label>
                      <select
                        value={decision?.kind === 'map' ? decision.to : ''}
                        onChange={(e) =>
                          setDecision(item.source.name, {
                            kind: 'map',
                            to: e.target.value,
                          })
                        }
                        disabled={decision?.kind !== 'map'}
                        className="text-xs p-1 rounded flex-1"
                        style={{
                          background: 'var(--color-bg)',
                          color: 'var(--color-fg)',
                          border: '1px solid var(--color-border)',
                        }}
                      >
                        {item.candidates.length === 0 && (
                          <option value="">Önerilen eşleşme yok</option>
                        )}
                        {item.candidates.map((c) => (
                          <option key={c.column.name} value={c.column.name}>
                            {c.column.name} ({c.column.sqlType}) —{' '}
                            {Math.round(c.score * 100)}%
                          </option>
                        ))}
                        {/* Fallback: allow user to pick ANY current column */}
                        {currentColumns
                          .filter(
                            (c) =>
                              !item.candidates.some(
                                (cand) => cand.column.name === c.name,
                              ),
                          )
                          .map((c) => (
                            <option key={c.name} value={c.name}>
                              {c.name} ({c.sqlType})
                            </option>
                          ))}
                      </select>
                    </div>

                    <label
                      className="text-xs flex items-center gap-1"
                      style={{ color: 'var(--color-fg)' }}
                    >
                      <input
                        type="radio"
                        name={`decision-${item.source.name}`}
                        checked={decision?.kind === 'skip'}
                        onChange={() =>
                          setDecision(item.source.name, { kind: 'skip' })
                        }
                      />
                      Atla (bu kolona bağlı widget'lar dahil edilmez)
                    </label>
                  </div>
                );
              })}
            </div>
          )}

          {error && (
            <div
              className="text-xs p-2 rounded"
              style={{
                background: 'var(--color-danger-bg, rgba(239, 68, 68, 0.1))',
                color: 'var(--color-danger, #ef4444)',
              }}
              role="alert"
            >
              {error}
            </div>
          )}
        </div>

        <footer
          className="px-5 py-3 border-t flex items-center justify-end gap-2"
          style={{ borderColor: 'var(--color-border)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-3 py-1.5 rounded hover:opacity-80"
            style={{ color: 'var(--color-muted)' }}
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={() => void handleApply()}
            disabled={!canApply}
            className="text-xs px-3 py-1.5 rounded text-white"
            style={{
              background: canApply
                ? 'var(--color-accent)'
                : 'var(--color-muted)',
              opacity: canApply ? 1 : 0.6,
            }}
          >
            {busy ? 'Uygulanıyor…' : 'Uygula'}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
