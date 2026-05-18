// FilterBar.jsx — exceltocharts filter bar with pinned slots + chips

function PinnedSlot({ label, value, hasValue, onClear }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <span style={{
        fontSize: 10, fontWeight: 700, textTransform: 'uppercase',
        letterSpacing: '0.05em', color: 'var(--color-muted)',
      }}>
        {label}
      </span>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '4px 8px', borderRadius: 6,
        border: '1px solid var(--color-border)',
        background: 'var(--color-bg)',
        fontSize: 12, color: 'var(--color-fg)',
        minWidth: 100,
      }}>
        <span style={{ flex: 1, color: hasValue ? 'var(--color-fg)' : 'var(--color-muted)' }}>
          {value}
        </span>
        {hasValue ? (
          <button onClick={onClear} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            color: 'var(--color-muted)', fontSize: 14, lineHeight: 1, padding: 0,
          }}>×</button>
        ) : (
          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
            <path d="M3 5l3 3 3-3" stroke="var(--color-muted)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        )}
      </div>
    </div>
  );
}

function FilterChip({ label, onRemove }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 8px', borderRadius: 4,
      border: '1px solid var(--color-accent-subtle)',
      background: 'var(--color-accent-subtle)',
      fontSize: 11, fontWeight: 500,
      color: 'var(--color-accent)',
    }}>
      {label}
      <button onClick={onRemove} style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: 'var(--color-accent)', fontSize: 14, lineHeight: 1, padding: 0,
      }}>×</button>
    </span>
  );
}

function FilterBar({ pinnedSlots = [], chips = [], onClearAll }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {/* Pinned filter slots */}
      {pinnedSlots.length > 0 && (
        <div style={{
          display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end',
          padding: '8px 12px', borderRadius: 8,
          border: '1px solid var(--color-border)',
          background: 'var(--color-surface)',
        }}>
          {pinnedSlots.map((slot, i) => (
            <PinnedSlot key={i} {...slot} />
          ))}
        </div>
      )}
      {/* Active chips */}
      {chips.length > 0 && (
        <div style={{
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8,
          padding: '8px 12px', borderRadius: 8,
          border: '1px solid var(--color-border)',
          background: 'var(--color-surface)',
          minHeight: 40,
        }}>
          {chips.map((chip, i) => (
            <FilterChip key={i} label={chip.label} onRemove={chip.onRemove} />
          ))}
          <button onClick={onClearAll} style={{
            marginLeft: 'auto', fontSize: 11, padding: '2px 8px',
            color: 'var(--color-danger)', background: 'none', border: 'none', cursor: 'pointer',
          }}>
            Tümünü temizle
          </button>
        </div>
      )}
    </div>
  );
}

Object.assign(window, { FilterBar, FilterChip, PinnedSlot });
