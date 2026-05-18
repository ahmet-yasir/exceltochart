// Dashboard.jsx — mock chart widgets + dashboard grid

// Placeholder chart renders a simple SVG bar/line/pie approximation
function ChartPlaceholder({ kind, colors }) {
  const c = colors || ['#2563eb','#7c3aed','#059669','#d97706','#dc2626','#0891b2'];
  if (kind === 'bar') {
    const bars = [
      { h: 60, v: 42 }, { h: 90, v: 63 }, { h: 75, v: 52 },
      { h: 110, v: 77 }, { h: 85, v: 59 }, { h: 95, v: 66 },
    ];
    return (
      <svg width="100%" height="100%" viewBox="0 0 280 130" preserveAspectRatio="xMidYMid meet">
        {bars.map((b, i) => (
          <rect key={i} x={10 + i * 44} y={130 - b.h} width={30} height={b.h} fill={c[0]} rx="2" opacity="0.85"/>
        ))}
        <line x1="8" y1="128" x2="272" y2="128" stroke="var(--color-border)" strokeWidth="1"/>
      </svg>
    );
  }
  if (kind === 'line') {
    const pts = [[20,90],[60,60],[100,75],[140,40],[180,55],[220,35],[260,50]];
    const d = pts.map((p,i) => `${i===0?'M':'L'}${p[0]},${p[1]}`).join(' ');
    const d2 = pts.map((p,i) => `${i===0?'M':'L'}${p[0]},${p[1]+25}`).join(' ');
    return (
      <svg width="100%" height="100%" viewBox="0 0 280 130" preserveAspectRatio="xMidYMid meet">
        <path d={d} fill="none" stroke={c[0]} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
        <path d={d2} fill="none" stroke={c[1]} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="5 3"/>
        <line x1="8" y1="128" x2="272" y2="128" stroke="var(--color-border)" strokeWidth="1"/>
      </svg>
    );
  }
  if (kind === 'pie') {
    // Simple 4-segment approximation
    return (
      <svg width="100%" height="100%" viewBox="0 0 130 130" preserveAspectRatio="xMidYMid meet">
        <circle cx="65" cy="65" r="50" fill={c[0]}/>
        <path d="M65,65 L65,15 A50,50 0 0,1 113,90 Z" fill={c[1]}/>
        <path d="M65,65 L113,90 A50,50 0 0,1 30,105 Z" fill={c[2]}/>
        <path d="M65,65 L30,105 A50,50 0 0,1 65,15 Z" fill={c[3]}/>
        <circle cx="65" cy="65" r="22" fill="var(--color-bg)"/>
      </svg>
    );
  }
  return <div style={{display:'flex',alignItems:'center',justifyContent:'center',height:'100%',color:'var(--color-muted)',fontSize:12}}>Chart</div>;
}

function MockChart({ title, kind, note, onRemove, onSettings, chartColors }) {
  return (
    <WidgetContainer title={title} onRemove={onRemove} onSettings={onSettings} note={note}>
      <div style={{ width: '100%', height: '100%', minHeight: 160, padding: 8 }}>
        <ChartPlaceholder kind={kind} colors={chartColors} />
      </div>
    </WidgetContainer>
  );
}

function DataTablePreview({ columns, rows }) {
  return (
    <div style={{
      border: '1px solid var(--color-border)', borderRadius: 8,
      background: 'var(--color-bg)', overflow: 'hidden',
    }}>
      <div style={{
        padding: '7px 12px', background: 'var(--color-surface)',
        borderBottom: '1px solid var(--color-border)',
        fontSize: 13, fontWeight: 500, color: 'var(--color-fg)',
        display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <span>Data Preview</span>
        <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--color-muted)' }}>{rows.length} rows shown</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{
          width: '100%', borderCollapse: 'collapse',
          fontSize: 12, color: 'var(--color-fg)',
        }}>
          <thead>
            <tr style={{ background: 'var(--color-surface)' }}>
              {columns.map(col => (
                <th key={col} style={{
                  padding: '6px 12px', textAlign: 'left', fontWeight: 600,
                  borderBottom: '1px solid var(--color-border)',
                  color: 'var(--color-muted)', whiteSpace: 'nowrap',
                  fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.04em',
                }}>
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} style={{
                borderBottom: '1px solid var(--color-border)',
                background: i % 2 === 0 ? 'transparent' : 'var(--color-surface)',
              }}>
                {row.map((cell, j) => (
                  <td key={j} style={{ padding: '5px 12px', whiteSpace: 'nowrap' }}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

Object.assign(window, { MockChart, DataTablePreview, ChartPlaceholder });
