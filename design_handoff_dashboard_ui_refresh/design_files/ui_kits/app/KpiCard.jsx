// KpiCard.jsx — exceltocharts KPI metric widget

function KpiCard({ title, value, delta, deltaPercent, periodA, periodB, onRemove, onSettings }) {
  const deltaColor = delta == null ? 'var(--color-muted)'
    : delta > 0 ? 'var(--color-success)'
    : delta < 0 ? 'var(--color-danger)'
    : 'var(--color-muted)';
  const arrow = delta == null ? '' : delta > 0 ? '▲' : delta < 0 ? '▼' : '·';
  const isCompare = delta != null;

  return (
    <WidgetContainer title={title} onRemove={onRemove} onSettings={onSettings}>
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', height: '100%', gap: 4, padding: 16,
      }}>
        <span style={{
          fontSize: 30, fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          color: 'var(--color-fg)',
        }}>
          {value}
        </span>
        {isCompare && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, marginTop: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: deltaColor, fontVariantNumeric: 'tabular-nums' }}>
              {arrow} {delta > 0 ? '+' : ''}{deltaPercent != null ? `${deltaPercent}%` : String(delta)}
            </span>
            {periodA && periodB && (
              <span style={{ fontSize: 10, color: 'var(--color-muted)' }}>
                {periodA} vs {periodB}
              </span>
            )}
          </div>
        )}
      </div>
    </WidgetContainer>
  );
}

Object.assign(window, { KpiCard });
