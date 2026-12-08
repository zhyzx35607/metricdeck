import type { DashboardShare } from './views'

export function buildDashboardViewHtml(share: DashboardShare): string {
  const metrics = new Map(share.metrics.map(metric => [metric.id ?? metric.column, metric]))
  const cards = share.view.cards.map(card => {
    if (card.kind === 'segment-change') return renderSegmentChange(card.analysis)
    const metric = metrics.get(card.id)
    if (!metric) return ''
    return card.kind === 'kpi' ? renderKpi(metric, share.view.filters.aggregation) : renderChart(metric)
  }).join('\n')
  const annotations = share.view.annotations.map(note => `<li>${escapeHtml(note)}</li>`).join('')
  const selectedMeasures = [...share.view.filters.selectedMeasures, ...(share.view.filters.derivedMeasures ?? [])]
  const aggregationLabel = share.view.filters.aggregation === 'sum' ? 'Sum' : share.view.filters.aggregation === 'count' ? 'Count' : 'Average'
  const filterSummary = `${share.view.filters.period} days · ${aggregationLabel} · ${selectedMeasures.map(id => escapeHtml(metrics.get(id)?.column ?? id)).join(', ')}`

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(share.view.name)} — MetricDeck</title>
<style>
:root{color-scheme:dark;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;background:#081020;color:#f8fafc}*{box-sizing:border-box}
body{margin:0;padding:clamp(16px,4vw,40px);min-height:100vh;background:radial-gradient(circle at 15% 0%,#13243b,#081020 55%)}main{max-width:1440px;margin:auto}
header{display:flex;justify-content:space-between;align-items:end;gap:24px;margin-bottom:24px}.eyebrow,.meta,.comparison,.note{color:#91a4bd}.eyebrow{font-size:11px;letter-spacing:.14em;text-transform:uppercase}h1{font-size:clamp(27px,4vw,42px);margin:5px 0}.meta{text-align:right;font-size:12px;line-height:1.7}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px}.card,.notes{min-width:0;padding:20px;border:1px solid #263b54;border-radius:14px;background:rgba(15,28,47,.94);box-shadow:0 18px 42px #02061755}.card h2{margin:0;color:#a9bad0;font-size:14px;font-weight:650}.card-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.tag{color:#91a4bd;font:700 9px ui-monospace,monospace}.value{margin:18px 0 5px;font-size:36px;font-weight:720;letter-spacing:-.04em}.change{margin:0 0 14px;color:#22d3ee;font-size:12px;font-weight:650}.comparison{display:flex;justify-content:space-between;gap:10px;padding-top:10px;border-top:1px solid #263b54;font-size:10px}.comparison strong{color:#cbd5e1;font-size:12px}.chart{display:block;width:100%;height:auto;margin-top:10px}.axis{stroke:#263b54;stroke-width:1}.line{fill:none;stroke:#22d3ee;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.dot{fill:#818cf8}.chart-label{fill:#91a4bd;font-size:11px}.notes{margin-top:16px}.notes h2{margin:0 0 10px;font-size:13px}.notes ul{margin:0;padding-left:20px}.notes li{padding:3px 0;color:#cbd5e1;font-size:12px}.footer{margin-top:20px;color:#71839a;font-size:11px}@media(max-width:640px){header{align-items:start;flex-direction:column}.meta{text-align:left}}
.segment-chart{display:block;width:100%;height:auto;margin-top:10px}.segment-zero{stroke:#263b54;stroke-dasharray:3 4}.segment-label,.segment-value{fill:#cbd5e1;font-size:10px}.segment-value{text-anchor:end}.segment-positive{fill:#22d3ee}.segment-negative{fill:#fb7185}
</style></head><body><main>
<header><div><div class="eyebrow">MetricDeck · Shared dashboard view</div><h1>${escapeHtml(share.view.name)}</h1><div class="meta">${escapeHtml(filterSummary)}</div></div><div class="meta">Source: ${escapeHtml(share.sourceName)}<br>Reporting period: ${escapeHtml(share.metrics[0]?.summary.currentLabel ?? '')}<br>Exported ${escapeHtml(new Date().toLocaleString())}</div></header>
<section class="grid">${cards}</section>
${annotations ? `<section class="notes"><h2>Annotations</h2><ul>${annotations}</ul></section>` : ''}
<footer class="footer">Self-contained HTML snapshot. Open it without MetricDeck or a network connection.</footer>
</main></body></html>`
}

function renderKpi(metric: DashboardShare['metrics'][number], aggregation: DashboardShare['view']['filters']['aggregation']): string {
  const { column, summary } = metric
  const previous = summary.previousValue === null ? 'No previous-period data' : formatMetricValue(metric, summary.previousValue)
  const change = summary.changePercent === null ? 'Change unavailable' : `${summary.changePercent > 0 ? '+' : ''}${summary.changePercent.toFixed(1)}% vs previous period`
  const current = metric.currentValueMissing ? '—' : formatMetricValue(metric, summary.currentValue)
  const tag = metric.format ? 'DERIVED' : aggregation === 'sum' ? 'SUM' : aggregation === 'count' ? 'COUNT' : 'AVG'
  return `<article class="card kpi"><div class="card-head"><h2>${escapeHtml(column)}</h2><span class="tag">${tag}</span></div><p class="value">${current}</p><p class="change">${escapeHtml(change)}</p><div class="comparison"><span>${escapeHtml(summary.previousLabel)}</span><strong>${escapeHtml(previous)}</strong></div></article>`
}

function renderChart(metric: DashboardShare['metrics'][number]): string {
  const { column, summary } = metric
  const points = summary.trend
  if (!points.length) return `<article class="card chart-card"><h2>${escapeHtml(column)} trend</h2><p class="comparison">No values in this reporting period.</p></article>`
  const values = points.map(point => point.value)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const spread = high - low || Math.abs(high) || 1
  const coordinates = points.map((point, index) => ({
    x: points.length === 1 ? 320 : 24 + (index / (points.length - 1)) * 592,
    y: 158 - ((point.value - low) / spread) * 124
  }))
  const line = coordinates.map(point => `${point.x},${point.y}`).join(' ')
  const dots = coordinates.map((point, index) => `<circle class="dot" cx="${point.x}" cy="${point.y}" r="4"><title>${escapeHtml(points[index]!.label)} · ${formatMetricValue(metric, points[index]!.value)}</title></circle>`).join('')
  return `<article class="card chart-card"><div class="card-head"><h2>${escapeHtml(column)} trend</h2><span class="tag">${points.length} POINTS</span></div><svg class="chart" viewBox="0 0 640 198" role="img" aria-label="${escapeHtml(column)} time series"><line class="axis" x1="24" y1="34" x2="616" y2="34"/><line class="axis" x1="24" y1="96" x2="616" y2="96"/><line class="axis" x1="24" y1="158" x2="616" y2="158"/><polyline class="line" points="${line}"/>${dots}<text class="chart-label" x="24" y="188">${escapeHtml(points[0]!.label)}</text><text class="chart-label" x="616" y="188" text-anchor="end">${escapeHtml(points.at(-1)!.label)}</text></svg></article>`
}

function renderSegmentChange(analysis: Extract<DashboardShare['view']['cards'][number], { kind: 'segment-change' }>['analysis']): string {
  const segments = analysis.segments.slice(0, 8)
  const maximum = Math.max(1, ...segments.map(segment => Math.abs(segment.change)))
  const height = Math.max(64, segments.length * 28 + 16)
  const bars = segments.map((segment, index) => {
    const width = Math.max(2, Math.abs(segment.change) / maximum * 150)
    const x = segment.change < 0 ? 365 - width : 365
    const y = index * 28 + 7
    return `<g><text class="segment-label" x="4" y="${y + 13}">${escapeHtml(segment.value)}</text><rect class="${segment.change >= 0 ? 'segment-positive' : 'segment-negative'}" x="${x}" y="${y}" width="${width}" height="18" rx="4"/><text class="segment-value" x="628" y="${y + 13}">${formatValue(segment.change)}</text></g>`
  }).join('')
  return `<article class="card segment-change"><div class="card-head"><h2>${escapeHtml(analysis.measureColumn)} · ${escapeHtml(analysis.dimension)}</h2><span class="tag">${escapeHtml(analysis.currentPeriod)} vs ${escapeHtml(analysis.previousPeriod)}</span></div><p class="change">${formatValue(analysis.currentTotal)} vs ${formatValue(analysis.previousTotal)} · Change ${analysis.totalChange > 0 ? '+' : ''}${formatValue(analysis.totalChange)}</p><svg class="segment-chart" viewBox="0 0 640 ${height}" role="img" aria-label="${escapeHtml(analysis.measureColumn)} contribution by ${escapeHtml(analysis.dimension)}"><line class="segment-zero" x1="365" y1="6" x2="365" y2="${height - 6}"/>${bars}</svg></article>`
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
}

function formatMetricValue(metric: DashboardShare['metrics'][number], value: number): string {
  if (metric.format === 'currency') return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (metric.format === 'percent') return `${value.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`
  return formatValue(value)
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)
}
