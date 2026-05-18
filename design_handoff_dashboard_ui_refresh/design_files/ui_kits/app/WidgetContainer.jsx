// WidgetContainer.jsx — exceltocharts widget wrapper

function DragHandle() {
  return (
    <span style={{ color: 'var(--color-muted)', cursor: 'grab', display: 'flex' }}>
      <svg width="12" height="12" viewBox="0 0 14 14" fill="currentColor">
        <circle cx="4" cy="3" r="1.2"/><circle cx="10" cy="3" r="1.2"/>
        <circle cx="4" cy="7" r="1.2"/><circle cx="10" cy="7" r="1.2"/>
        <circle cx="4" cy="11" r="1.2"/><circle cx="10" cy="11" r="1.2"/>
      </svg>
    </span>
  );
}

function SettingsBtn({ onClick }) {
  return (
    <button onClick={onClick} style={{
      background: 'none', border: 'none', cursor: 'pointer',
      color: 'var(--color-muted)', display: 'flex', padding: 0,
    }}>
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
        <line x1="2" y1="4" x2="14" y2="4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        <circle cx="10.5" cy="4" r="1.7" fill="var(--color-surface)" stroke="currentColor" strokeWidth="1.5"/>
        <line x1="2" y1="8" x2="14" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        <circle cx="5" cy="8" r="1.7" fill="var(--color-surface)" stroke="currentColor" strokeWidth="1.5"/>
        <line x1="2" y1="12" x2="14" y2="12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
        <circle cx="10.5" cy="12" r="1.7" fill="var(--color-surface)" stroke="currentColor" strokeWidth="1.5"/>
      </svg>
    </button>
  );
}

function RemoveBtn({ onClick }) {
  return (
    <button onClick={onClick} style={{
      background: 'none', border: 'none', cursor: 'pointer',
      color: 'var(--color-muted)', display: 'flex', padding: 0,
    }}>
      <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
        <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
      </svg>
    </button>
  );
}

function WidgetContainer({ title, isLoading, error, children, onSettings, onRemove, note }) {
  return (
    <section style={{
      position: 'relative', display: 'flex', flexDirection: 'column', height: '100%',
      borderRadius: 8, border: '1px solid var(--color-border)',
      background: 'var(--color-bg)', overflow: 'hidden',
    }}>
      {/* Title bar */}
      <header style={{
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '7px 10px',
        background: 'var(--color-surface)',
        borderBottom: '1px solid var(--color-border)',
        flexShrink: 0,
      }}>
        <DragHandle />
        <span style={{
          flex: 1, fontSize: 13, fontWeight: 500, color: 'var(--color-fg)',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {title}
        </span>
        {onSettings && <SettingsBtn onClick={onSettings} />}
        {onRemove && <RemoveBtn onClick={onRemove} />}
      </header>

      {/* Body */}
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        {error ? (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', height: '100%', gap: 8, padding: 16,
            fontSize: 12, color: 'var(--color-danger)',
          }}>
            <span>This widget failed to load.</span>
            <button style={{
              fontSize: 11, padding: '3px 10px', borderRadius: 4,
              border: '1px solid var(--color-danger)', color: 'var(--color-danger)',
              background: 'none', cursor: 'pointer',
            }}>Retry</button>
          </div>
        ) : children}

        {/* Loading overlay */}
        {isLoading && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            background: 'color-mix(in srgb, var(--color-bg) 70%, transparent)',
          }}>
            <div className="spinner" />
          </div>
        )}
      </div>

      {/* Footer note */}
      {note && (
        <footer style={{
          padding: '5px 10px', fontSize: 11, fontStyle: 'italic',
          background: 'var(--color-surface)',
          borderTop: '1px solid var(--color-border)',
          color: 'var(--color-muted)',
        }}>
          {note}
        </footer>
      )}
    </section>
  );
}

Object.assign(window, { WidgetContainer });
