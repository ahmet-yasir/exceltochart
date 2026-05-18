// Sidebar.jsx — exceltocharts sidebar component

function Sidebar({ open, onToggle, children }) {
  return (
    <>
      {/* Hamburger button when sidebar is closed */}
      {!open && (
        <button
          onClick={onToggle}
          style={{
            position: 'fixed', top: 12, left: 12, zIndex: 200,
            width: 36, height: 36, borderRadius: 8,
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-fg)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', boxShadow: '0 1px 4px var(--color-shadow)',
          }}
          aria-label="Open panel"
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path d="M3 5h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <path d="M3 9h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <path d="M3 13h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </button>
      )}

      {/* Mobile backdrop */}
      {open && (
        <div
          onClick={onToggle}
          style={{
            position: 'fixed', inset: 0, zIndex: 149,
            background: 'rgba(0,0,0,0.3)',
          }}
        />
      )}

      {/* Sidebar panel */}
      <aside style={{
        position: 'fixed', top: 0, left: 0, zIndex: 150,
        width: 280, height: '100%',
        background: 'var(--color-bg)',
        borderRight: '1px solid var(--color-border)',
        boxShadow: open ? '0 20px 40px var(--color-shadow)' : 'none',
        transform: open ? 'translateX(0)' : 'translateX(-100%)',
        transition: 'transform 0.25s ease',
        display: 'flex', flexDirection: 'column',
        overflowY: 'auto', overflowX: 'hidden',
      }}>
        {/* Header */}
        <header style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '10px 14px',
          background: 'var(--color-surface)',
          borderBottom: '1px solid var(--color-border)',
          flexShrink: 0,
        }}>
          <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: 'var(--color-fg)' }}>
            exceltocharts
          </span>
          <button
            onClick={onToggle}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              color: 'var(--color-muted)', display: 'flex', padding: 2,
            }}
            aria-label="Close panel"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
              <path d="M2 2L12 12M12 2L2 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            </svg>
          </button>
        </header>

        {/* Body */}
        <div style={{ flex: 1, padding: 10, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {children}
        </div>
      </aside>
    </>
  );
}

function SidebarSection({ title, children }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {title && (
        <h3 style={{
          fontSize: 11, fontWeight: 700, textTransform: 'uppercase',
          letterSpacing: '0.05em', color: 'var(--color-muted)',
          padding: '0 4px', marginTop: 2,
        }}>
          {title}
        </h3>
      )}
      {children}
    </div>
  );
}

function SidebarDivider() {
  return <hr style={{ border: 'none', borderTop: '1px solid var(--color-border)', margin: '6px 0' }} />;
}

Object.assign(window, { Sidebar, SidebarSection, SidebarDivider });
