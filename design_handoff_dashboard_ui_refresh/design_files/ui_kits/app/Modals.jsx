// Modals.jsx — Query Builder modal + Privacy modal

function Overlay({ children, onClose }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 100,
        background: 'rgba(0,0,0,0.4)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
      }}
    >
      <div onClick={e => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

function QueryBuilderModal({ open, onClose, onAdd }) {
  const [kind, setKind] = React.useState('bar');
  const [title, setTitle] = React.useState('Count of Sales by Region');

  const kinds = [
    { value: 'bar', label: 'Bar' },
    { value: 'line', label: 'Çizgi' },
    { value: 'pie', label: 'Pasta' },
    { value: 'kpi', label: 'KPI' },
    { value: 'compare-table', label: 'Kars. Tab.', disabled: true },
  ];

  if (!open) return null;

  return (
    <Overlay onClose={onClose}>
      <div style={{
        background: 'var(--color-bg)',
        border: '1px solid var(--color-border)',
        borderRadius: 10, padding: 20, width: 360,
        boxShadow: '0 20px 40px rgba(0,0,0,0.18)',
        display: 'flex', flexDirection: 'column', gap: 14,
        maxHeight: '85vh', overflowY: 'auto',
        color: 'var(--color-fg)',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: 15, fontWeight: 600 }}>Widget Ekle</h2>
          <button onClick={onClose} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--color-muted)', fontSize: 20, lineHeight: 1,
          }}>×</button>
        </div>

        {/* Kind selector */}
        <div>
          <label style={{ fontSize: 11, color: 'var(--color-muted)', display: 'block', marginBottom: 4 }}>Widget türü</label>
          <div style={{ display: 'flex', gap: 4 }}>
            {kinds.map(k => (
              <button key={k.value}
                disabled={k.disabled}
                onClick={() => !k.disabled && setKind(k.value)}
                style={{
                  flex: 1, fontSize: 11, padding: '5px 4px', borderRadius: 4,
                  border: '1px solid var(--color-border)',
                  background: kind === k.value && !k.disabled ? 'var(--color-accent)' : 'transparent',
                  color: kind === k.value && !k.disabled ? '#fff'
                    : k.disabled ? 'var(--color-muted)' : 'var(--color-fg)',
                  opacity: k.disabled ? 0.45 : 1,
                  cursor: k.disabled ? 'not-allowed' : 'pointer',
                }}>
                {k.label}
              </button>
            ))}
          </div>
        </div>

        {/* Group-by */}
        {kind !== 'kpi' && (
          <div>
            <label style={{ fontSize: 11, color: 'var(--color-muted)', display: 'block', marginBottom: 4 }}>Grupla</label>
            <select style={{
              width: '100%', fontSize: 12, padding: '5px 8px',
              borderRadius: 6, border: '1px solid var(--color-border)',
              background: 'var(--color-bg)', color: 'var(--color-fg)',
            }}>
              <option>Region (TEXT)</option>
              <option>Month (DATE)</option>
              <option>Product Category (TEXT)</option>
            </select>
          </div>
        )}

        {/* Metric */}
        <div>
          <label style={{ fontSize: 11, color: 'var(--color-muted)', display: 'block', marginBottom: 4 }}>Metrik sütun</label>
          <select style={{
            width: '100%', fontSize: 12, padding: '5px 8px',
            borderRadius: 6, border: '1px solid var(--color-border)',
            background: 'var(--color-bg)', color: 'var(--color-fg)',
          }}>
            <option>Sales Amount (DOUBLE)</option>
            <option>Quantity (BIGINT)</option>
            <option>Profit (DOUBLE)</option>
          </select>
        </div>

        {/* Aggregation */}
        <div>
          <label style={{ fontSize: 11, color: 'var(--color-muted)', display: 'block', marginBottom: 4 }}>Toplama işlemi</label>
          <select style={{
            width: '100%', fontSize: 12, padding: '5px 8px',
            borderRadius: 6, border: '1px solid var(--color-border)',
            background: 'var(--color-bg)', color: 'var(--color-fg)',
          }}>
            <option>Sum</option>
            <option>Count</option>
            <option>Average</option>
            <option>Max</option>
            <option>Min</option>
          </select>
        </div>

        {/* Title */}
        <div>
          <label style={{ fontSize: 11, color: 'var(--color-muted)', display: 'block', marginBottom: 4 }}>Başlık</label>
          <input
            type="text" value={title}
            onChange={e => setTitle(e.target.value)}
            style={{
              width: '100%', fontSize: 12, padding: '5px 8px',
              borderRadius: 6, border: '1px solid var(--color-border)',
              background: 'var(--color-bg)', color: 'var(--color-fg)',
            }}
          />
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button onClick={onClose} style={{
            fontSize: 12, padding: '5px 12px', border: 'none',
            background: 'none', color: 'var(--color-muted)', cursor: 'pointer',
          }}>Vazgeç</button>
          <button onClick={() => { onAdd && onAdd({ kind, title }); onClose(); }} style={{
            fontSize: 12, padding: '5px 14px', borderRadius: 6, border: 'none',
            background: 'var(--color-accent)', color: '#fff', cursor: 'pointer', fontWeight: 500,
          }}>Ekle</button>
        </div>
      </div>
    </Overlay>
  );
}

function PrivacyModal({ open, onClose }) {
  if (!open) return null;
  return (
    <Overlay onClose={onClose}>
      <div style={{
        background: 'var(--color-bg)',
        border: '1px solid var(--color-border)',
        borderRadius: 10, padding: 24, width: 380,
        boxShadow: '0 20px 40px rgba(0,0,0,0.18)',
        display: 'flex', flexDirection: 'column', gap: 16,
        color: 'var(--color-fg)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2"/>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
          </svg>
          <h2 style={{ fontSize: 15, fontWeight: 600 }}>Privacy & Offline Mode</h2>
          <button onClick={onClose} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-muted)', fontSize: 20 }}>×</button>
        </div>
        <p style={{ fontSize: 13, color: 'var(--color-muted)', lineHeight: 1.6 }}>
          Your data never leaves your browser. All parsing, filtering, and aggregation runs locally using DuckDB-WASM. No backend, no cloud, no telemetry.
        </p>
        <ul style={{ fontSize: 12, color: 'var(--color-muted)', lineHeight: 1.8, paddingLeft: 16 }}>
          <li>Zero network calls during normal use</li>
          <li>Files stored in browser OPFS — never uploaded</li>
          <li>Dashboard configs saved to IndexedDB only</li>
        </ul>
        <button onClick={onClose} style={{
          alignSelf: 'flex-end', fontSize: 12, padding: '5px 16px',
          borderRadius: 6, border: '1px solid var(--color-border)',
          background: 'var(--color-surface)', color: 'var(--color-fg)',
          cursor: 'pointer',
        }}>Kapat</button>
      </div>
    </Overlay>
  );
}

Object.assign(window, { QueryBuilderModal, PrivacyModal });
