import type { DashboardShare } from './views'
import { renderMonthlyTargetSnapshot, type SnapshotMonthlyTarget } from '../csv-scorecards/snapshot'
import { metricTargetDescription, metricTargetScale, type MetricTarget } from '../metric-targets/targets'
import {
  businessEventBodyClass,
  businessEventExportScript,
  businessEventExportStyles,
  renderBusinessEventMarkers,
  renderBusinessEventSection
} from '../business-event-annotations/export'

export function buildDashboardViewHtml(share: DashboardShare, monthlyTargets: SnapshotMonthlyTarget[] = []): string {
  const metrics = new Map(share.metrics.map(metric => [metric.id ?? metric.column, metric]))
  const cards = share.view.cards.map((card, index) => {
    if (card.kind === 'segment-change') return renderSegmentChange(card.analysis)
    const metric = metrics.get(card.id)
    if (!metric) return ''
    return card.kind === 'kpi' ? renderKpi(metric, share) : renderChart(metric, share, index)
  }).join('\n')
  const annotations = share.view.annotations.map(note => `<li>${escapeHtml(note)}</li>`).join('')
  const selectedMeasures = [...share.view.filters.selectedMeasures, ...(share.view.filters.derivedMeasures ?? [])]
  const aggregationLabel = share.view.filters.aggregation === 'sum' ? '求和' : share.view.filters.aggregation === 'count' ? '计数' : '平均值'
  const filterSummary = `最近 ${share.view.filters.period} 天 · ${aggregationLabel} · ${selectedMeasures.map(id => metrics.get(id)?.column ?? id).join('、')}`
  const monthlyTargetCards = monthlyTargets.map(renderMonthlyTargetSnapshot).join('\n')
  const monthlyTargetSection = monthlyTargetCards
    ? `<section class="goal-snapshot"><h2>月度目标进度</h2><div class="goal-grid">${monthlyTargetCards}</div></section>`
    : ''
  const eventSection = renderBusinessEventSection(share.view.businessEvents, Object.fromEntries(
    share.metrics.map(metric => [metric.id ?? metric.column, metric.column])
  ))

  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(share.view.name)} — MetricDeck</title>
<style>
:root{color-scheme:dark;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;background:#081020;color:#f8fafc}*{box-sizing:border-box}
body{margin:0;padding:clamp(16px,4vw,40px);min-height:100vh;background:radial-gradient(circle at 15% 0%,#13243b,#081020 55%)}main{max-width:1440px;margin:auto}
header{display:flex;justify-content:space-between;align-items:end;gap:24px;margin-bottom:24px}.eyebrow,.meta,.comparison,.note{color:#91a4bd}.eyebrow{font-size:11px;letter-spacing:.14em;text-transform:uppercase}h1{font-size:clamp(27px,4vw,42px);margin:5px 0}.meta{text-align:right;font-size:12px;line-height:1.7}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:16px}.card,.notes{min-width:0;padding:20px;border:1px solid #263b54;border-radius:14px;background:rgba(15,28,47,.94);box-shadow:0 18px 42px #02061755}.card h2{margin:0;color:#a9bad0;font-size:14px;font-weight:650}.card-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.tag{color:#91a4bd;font:700 9px ui-monospace,monospace}.value{margin:18px 0 5px;font-size:36px;font-weight:720;letter-spacing:-.04em}.change{margin:0 0 14px;color:#22d3ee;font-size:12px;font-weight:650}.comparison{display:flex;justify-content:space-between;gap:10px;padding-top:10px;border-top:1px solid #263b54;font-size:10px}.comparison strong{color:#cbd5e1;font-size:12px}.chart{display:block;width:100%;height:auto;margin-top:10px}.axis{stroke:#263b54;stroke-width:1}.line{fill:none;stroke:#22d3ee;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.dot{fill:#818cf8}.chart-label{fill:#91a4bd;font-size:11px}.notes{margin-top:16px}.notes h2{margin:0 0 10px;font-size:13px}.notes ul{margin:0;padding-left:20px}.notes li{padding:3px 0;color:#cbd5e1;font-size:12px}.footer{margin-top:20px;color:#71839a;font-size:11px}@media(max-width:640px){header{align-items:start;flex-direction:column}.meta{text-align:left}}
.segment-chart{display:block;width:100%;height:auto;margin-top:10px}.segment-zero{stroke:#263b54;stroke-dasharray:3 4}.segment-label,.segment-value{fill:#cbd5e1;font-size:10px}.segment-value{text-anchor:end}.segment-positive{fill:#22d3ee}.segment-negative{fill:#fb7185}
.moving-average-series{fill:none;stroke:#fbbf24;stroke-width:3;stroke-dasharray:7 5;stroke-linecap:round;stroke-linejoin:round}.chart-legend{display:flex;gap:14px;margin:8px 0 0;color:#91a4bd;font-size:10px}.chart-legend span{display:inline-flex;align-items:center;gap:6px}.chart-key{display:inline-block;width:18px;border-top:3px solid #22d3ee}.chart-key.average{border-top:3px dashed #fbbf24}
.metric-bar{fill:#22d3ee;opacity:.85}.metric-target-line{stroke:#fbbf24;stroke-width:2;stroke-dasharray:7 5}.metric-target-label{fill:#fbbf24;font-size:11px;font-weight:650;paint-order:stroke;stroke:#0f1c2f;stroke-width:4;stroke-linejoin:round}.metric-target-status{margin:14px 0;padding:12px;border:1px solid #475569;border-radius:8px;font-size:11px;line-height:1.6}.metric-target-status strong{display:block;color:#fbbf24}.metric-target-met strong,.metric-target-at strong{color:#34d399}.metric-target-status span{color:#a9bad0}.metric-target-status p{margin:4px 0 0;color:#cbd5e1}
.goal-snapshot{margin-top:24px}.goal-snapshot>h2{font-size:19px}.goal-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:14px}.goal-card{padding:18px;border:1px solid #263b54;border-radius:14px;background:rgba(15,28,47,.94)}.goal-card h3{margin:0;font-size:15px}.goal-period,.goal-method{margin:5px 0;color:#91a4bd;font-size:10px}.goal-card dl{display:flex;justify-content:space-between;gap:12px;margin:12px 0 0}.goal-card dl div{display:grid;gap:4px}.goal-card dt{color:#91a4bd;font-size:10px}.goal-card dd{margin:0;font-size:14px;font-weight:700}.goal-gap{margin:12px 0 0;font-size:12px}.goal-completion{margin:8px 0 0;color:#91a4bd;font-size:11px}.goal-completion strong{color:#f8fafc}
${businessEventExportStyles}
</style></head><body class="${businessEventBodyClass(share.view.businessEvents)}"><main>
<header><div><div class="eyebrow">MetricDeck · 仪表盘视图</div><h1>${escapeHtml(share.view.name)}</h1><div class="meta">${escapeHtml(filterSummary)}</div></div><div class="meta">数据来源：${escapeHtml(share.sourceName)}<br>统计期间：${escapeHtml(share.metrics[0]?.summary.currentLabel ?? '')}<br>导出时间：${escapeHtml(new Date().toLocaleString('zh-CN'))}</div></header>
<section class="grid">${cards}</section>
${eventSection}
${monthlyTargetSection}
${annotations ? `<section class="notes"><h2>复盘备注</h2><ul>${annotations}</ul></section>` : ''}
<footer class="footer">本报告为独立 HTML 快照，可脱离 MetricDeck 和网络连接查看。</footer>
</main><script>${businessEventExportScript}</script></body></html>`
}

function renderKpi(metric: DashboardShare['metrics'][number], share: DashboardShare): string {
  const { column, summary } = metric
  const { aggregation } = share.view.filters
  const previous = summary.previousValue === null ? '无对比期数据' : formatMetricValue(metric, summary.previousValue)
  const change = summary.changePercent === null ? '无法计算变化' : `较对比期 ${summary.changePercent > 0 ? '+' : ''}${summary.changePercent.toFixed(1)}%`
  const current = metric.currentValueMissing ? '—' : formatMetricValue(metric, summary.currentValue)
  const tag = metric.format ? '派生指标' : aggregation === 'sum' ? '求和' : aggregation === 'count' ? '计数' : '平均值'
  const target = share.view.filters.metricTargets?.[metric.id ?? column]
  const targetStatus = target ? renderMetricTargetStatus(metric, target) : ''
  return `<article class="card kpi"><div class="card-head"><h2>${escapeHtml(column)}</h2><span class="tag">${tag}</span></div><p class="value">${current}</p><p class="change">${escapeHtml(change)}</p>${targetStatus}<div class="comparison"><span>${escapeHtml(summary.previousLabel)}</span><strong>${escapeHtml(previous)}</strong></div></article>`
}

function renderMetricTargetStatus(metric: DashboardShare['metrics'][number], target: MetricTarget): string {
  const description = metricTargetDescription(target, (metric.chartTrend ?? metric.summary.trend).map(point => point.value), value => formatMetricValue(metric, value))
  const latest = description.current === null ? '暂无有效数据' : `最新有效值 ${formatMetricValue(metric, description.current)}`
  return `<section class="metric-target-status metric-target-${description.status}"><strong>${escapeHtml(description.label)}</strong><span>${escapeHtml(target.name)} · ${target.direction === 'higher' ? '至少' : '至多'} ${escapeHtml(formatMetricValue(metric, target.value))}</span><p>${escapeHtml(latest)} · ${escapeHtml(description.detail)}</p></section>`
}

function renderChart(metric: DashboardShare['metrics'][number], share: DashboardShare, chartIndex: number): string {
  const { column, summary } = metric
  const points = metric.chartTrend
    ? metric.chartTrend.map(point => ({ ...point, label: point.label ?? point.date }))
    : summary.trend.map(point => ({ ...point, date: '', movingAverage: null, daysIncluded: 0 }))
  const target = share.view.filters.metricTargets?.[metric.id ?? column]
  const chartType = share.view.filters.chartTypes?.[metric.id ?? column] ?? 'line'
  const smoothingWindow = share.view.filters.smoothingWindow ?? 0
  const showAverage = smoothingWindow > 0 && share.view.filters.aggregation !== 'average'
  const values = points.flatMap(point => [point.value, ...(showAverage ? [point.movingAverage] : [])])
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  const scale = metricTargetScale(values, target, chartType === 'bar')
  const barWidth = Math.min(36, Math.max(1, 580 / Math.max(1, points.length) * .7))
  const coordinates = points.map((point, index) => ({
    ...point,
    x: chartType === 'bar' ? 30 + (index + .5) * 580 / points.length
      : points.length === 1 ? 320 : 30 + index / (points.length - 1) * 580,
    rawY: typeof point.value === 'number' && Number.isFinite(point.value) ? scale.y(point.value) : null,
    averageY: typeof point.movingAverage === 'number' && Number.isFinite(point.movingAverage) ? scale.y(point.movingAverage) : null
  }))
  const path = (key: 'rawY' | 'averageY') => coordinates.map((point, index) => point[key] === null
    ? ''
    : `${index === 0 || coordinates[index - 1]![key] === null ? 'M' : 'L'}${point.x},${point[key]}`).join(' ')
  const validPoints = coordinates.filter(point => point.rawY !== null)
  const dots = chartType === 'line' ? validPoints.map(point => `<circle class="dot" cx="${point.x}" cy="${point.rawY}" r="4"><title>${escapeHtml(point.label)} · ${formatMetricValue(metric, point.value!)}</title></circle>`).join('') : ''
  const series = chartType === 'bar'
    ? validPoints.map(point => `<rect class="metric-bar" x="${point.x - barWidth / 2}" y="${Math.min(point.rawY!, scale.y(0))}" width="${barWidth}" height="${Math.max(1, Math.abs(point.rawY! - scale.y(0)))}" rx="2"><title>${escapeHtml(point.label)} · ${formatMetricValue(metric, point.value!)}</title></rect>`).join('')
    : `<path class="line" d="${path('rawY')}"/>`
  const markers = renderBusinessEventMarkers(share.view.businessEvents, coordinates, { left: 30, right: 610 }, { top: 40, bottom: 176 }, [metric.id ?? column, column], chartIndex)
  const average = showAverage ? `<path class="moving-average-series" d="${path('averageY')}"/>` : ''
  const targetLine = target ? `<g class="metric-target"><line class="metric-target-line" x1="30" y1="${scale.y(target.value)}" x2="610" y2="${scale.y(target.value)}"/><text class="metric-target-label" x="606" y="${scale.y(target.value) - 7}" text-anchor="end">${escapeHtml(target.name)} · ${target.direction === 'higher' ? '≥' : '≤'} ${escapeHtml(formatMetricValue(metric, target.value))}</text></g>` : ''
  const legend = showAverage ? `<div class="chart-legend"><span><i class="chart-key"></i>每日原值</span><span><i class="chart-key average"></i>${smoothingWindow} 日移动平均</span></div>` : ''
  const labels = points.length ? `<text class="chart-label" x="30" y="207">${escapeHtml(points[0]!.label)}</text><text class="chart-label" x="610" y="207" text-anchor="end">${escapeHtml(points.at(-1)!.label)}</text>` : ''
  const noData = validPoints.length ? '' : '<p class="comparison">当前统计期间内没有有效数据，暂无达标状态。</p>'
  return `<article class="card chart-card"><div class="card-head"><h2>${escapeHtml(column)}趋势</h2><span class="tag">${points.length} 个数据点</span></div><svg class="chart" viewBox="0 0 640 220" role="img" aria-label="${escapeHtml(column)}时间趋势"><line class="axis" x1="30" y1="40" x2="610" y2="40"/><line class="axis" x1="30" y1="108" x2="610" y2="108"/><line class="axis" x1="30" y1="176" x2="610" y2="176"/>${markers}${series}${average}${dots}${targetLine}${labels}</svg>${legend}${noData}</article>`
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
  return `<article class="card segment-change"><div class="card-head"><h2>${escapeHtml(analysis.measureColumn)} · ${escapeHtml(analysis.dimension)}</h2><span class="tag">${escapeHtml(analysis.currentPeriod)} 对比 ${escapeHtml(analysis.previousPeriod)}</span></div><p class="change">${formatValue(analysis.currentTotal)} 对比 ${formatValue(analysis.previousTotal)} · 变化 ${analysis.totalChange > 0 ? '+' : ''}${formatValue(analysis.totalChange)}</p><svg class="segment-chart" viewBox="0 0 640 ${height}" role="img" aria-label="${escapeHtml(analysis.measureColumn)}按${escapeHtml(analysis.dimension)}拆解变化"><line class="segment-zero" x1="365" y1="6" x2="365" y2="${height - 6}"/>${bars}</svg></article>`
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

function formatMetricValue(metric: DashboardShare['metrics'][number], value: number): string {
  if (metric.format === 'currency') return value.toLocaleString('zh-CN', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (metric.format === 'percent') return `${value.toLocaleString('zh-CN', { maximumFractionDigits: 1 })}%`
  return formatValue(value)
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)
}
