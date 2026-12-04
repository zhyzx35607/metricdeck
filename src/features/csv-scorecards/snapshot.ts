import type { Aggregation, MetricSummary } from './data'

export interface SnapshotMetric {
  id?: string
  column: string
  summary: MetricSummary
  format?: 'number' | 'currency' | 'percent'
  currentValueMissing?: boolean
}

export function buildScorecardSnapshot(
  title: string,
  sourceName: string,
  aggregation: Aggregation,
  metrics: SnapshotMetric[]
): string {
  const cards = metrics.map(({ column, summary }) => {
    const current = formatValue(summary.currentValue)
    const previous = summary.previousValue === null ? 'No previous-period data' : formatValue(summary.previousValue)
    const change = summary.changePercent === null
      ? 'Change unavailable'
      : `${summary.changePercent > 0 ? '+' : ''}${summary.changePercent.toFixed(1)}% vs previous period`
    return `<article class="metric">
      <div class="metric-heading"><h2>${escapeHtml(column)}</h2><span>${aggregation === 'sum' ? 'SUM' : 'AVG'}</span></div>
      <p class="value">${current}</p>
      <p class="change">${escapeHtml(change)}</p>
      <div class="comparison"><span>${escapeHtml(summary.previousLabel)}</span><strong>${escapeHtml(previous)}</strong></div>
      ${renderChart(column, summary)}
    </article>`
  }).join('\n')

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} — MetricDeck CSV Scorecards</title>
  <style>
    :root{color-scheme:dark;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;background:#081020;color:#f8fafc}
    *{box-sizing:border-box}body{margin:0;padding:32px;background:radial-gradient(circle at 15% 0%,#13243b,#081020 55%);min-height:100vh}
    main{max-width:1440px;margin:auto}.masthead{display:flex;justify-content:space-between;align-items:end;gap:24px;margin-bottom:28px}
    h1{font-size:clamp(28px,4vw,42px);margin:4px 0 8px}.eyebrow,.meta,.period,.prior{color:#91a4bd}.eyebrow{font-size:12px;letter-spacing:.14em;text-transform:uppercase}
    .meta{text-align:right;font-size:13px;line-height:1.7}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px}
    .metric{padding:22px;border:1px solid #263b54;border-radius:16px;background:rgba(15,28,47,.94);box-shadow:0 18px 42px #02061755;min-width:0}
    .metric-heading{display:flex;justify-content:space-between;align-items:center;margin:0 0 14px}.metric-heading h2{font-size:15px;font-weight:600;color:#a9bad0;margin:0}.metric-heading span{border:1px solid #263b54;border-radius:5px;padding:4px 6px;color:#91a4bd;font:700 9px ui-monospace,monospace}
    .value{font-size:38px;font-weight:720;letter-spacing:-.04em;margin:0 0 8px}
    .change{color:#22d3ee;font-size:14px;font-weight:650;margin:0 0 15px}.comparison{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding-top:10px;border-top:1px solid #263b54;color:#91a4bd;font-size:10px}.comparison strong{color:#a9bad0;font-size:12px}
    .chart{width:100%;height:auto;display:block;margin-top:14px}.axis{stroke:#263b54;stroke-width:1}.line{fill:none;stroke:#22d3ee;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.dot{fill:#818cf8}
    .chart-label{fill:#91a4bd;font-size:11px}.footer{margin-top:24px;color:#71839a;font-size:12px}
    @media(max-width:650px){body{padding:18px}.masthead{align-items:start;flex-direction:column}.meta{text-align:left}}
  </style>
</head>
<body>
  <main>
    <header class="masthead"><div><div class="eyebrow">MetricDeck · CSV scorecards</div><h1>${escapeHtml(title)}</h1><div class="meta">${escapeHtml(metrics[0]?.summary.currentLabel ?? '')}<br>${escapeHtml(metrics[0]?.summary.previousLabel ?? '')}</div></div>
      <div class="meta">Source: ${escapeHtml(sourceName)}<br>Aggregation: ${aggregation === 'sum' ? 'Sum' : 'Average'}<br>Exported ${new Date().toLocaleString()}</div>
    </header>
    <section class="grid">${cards}</section>
    <footer class="footer">Self-contained HTML snapshot. It can be opened without MetricDeck or a network connection.</footer>
  </main>
</body>
</html>`
}

function renderChart(column: string, summary: MetricSummary): string {
  const points = summary.trend
  if (points.length === 0) return '<p class="prior">No values in this reporting period.</p>'
  const values = points.map(({ value }) => value)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const spread = high - low || Math.abs(high) || 1
  const coords = points.map(({ value }, index) => {
    const x = points.length === 1 ? 320 : 24 + (index / (points.length - 1)) * 592
    const y = 158 - ((value - low) / spread) * 124
    return { x, y }
  })
  const line = coords.map(({ x, y }) => `${x},${y}`).join(' ')
  const start = points[0]!.label
  const end = points.at(-1)!.label
  const dots = coords.map(({ x, y }, index) => `<circle class="dot" cx="${x}" cy="${y}" r="4"><title>${escapeHtml(formatValue(points[index]!.value))}</title></circle>`).join('')
  return `<svg class="chart" viewBox="0 0 640 198" role="img" aria-label="${escapeHtml(column)} time series">
    <line class="axis" x1="24" y1="34" x2="616" y2="34"/><line class="axis" x1="24" y1="96" x2="616" y2="96"/><line class="axis" x1="24" y1="158" x2="616" y2="158"/>
    <polyline class="line" points="${line}"/>${dots}
    <text class="chart-label" x="24" y="188">${escapeHtml(start)}</text><text class="chart-label" x="616" y="188" text-anchor="end">${escapeHtml(end)}</text>
  </svg>`
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]!)
}
