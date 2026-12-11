import type { Aggregation, MetricSummary } from './data'
import type { GoalPeriod, ImprovementDirection, MetricAggregation } from '../metric-goals/data/goal'
import type { MonthlyTargetProgress } from '../monthly-targets/monthlyTarget'
import type { MissingDatePolicy, MovingAverageWindow, SmoothedTrendPoint } from '../trend-smoothing/calculations'
import type { BusinessEventState } from '../business-event-annotations/events'
import { metricTargetDescription, metricTargetScale, type MetricChartType, type MetricTarget } from '../metric-targets/targets'
import {
  businessEventBodyClass,
  businessEventExportScript,
  businessEventExportStyles,
  renderBusinessEventMarkers,
  renderBusinessEventSection
} from '../business-event-annotations/export'

export interface ScorecardTrendPoint extends SmoothedTrendPoint {
  label?: string
}

export interface ScorecardSmoothing {
  window: MovingAverageWindow | 0
  missingDatePolicy: MissingDatePolicy
}

export interface SnapshotMetric {
  id?: string
  column: string
  summary: MetricSummary
  format?: 'number' | 'currency' | 'percent'
  currentValueMissing?: boolean
  chartTrend?: ScorecardTrendPoint[]
}

export interface SnapshotTargetGoal {
  metricId: string
  column: string
  period: GoalPeriod
  target: number
  direction: ImprovementDirection
  current: number | null
  gap: number
  reached: boolean
  completionPercent: number | null
  periodStart: string
  periodEnd: string
  aggregation: MetricAggregation
}

export interface SnapshotMonthlyTarget {
  metricId: string
  column: string
  aggregation: Aggregation
  progress: MonthlyTargetProgress
  filterSummary?: string
}

export interface ScorecardChartOptions {
  metricTargets?: Record<string, MetricTarget>
  chartTypes?: Record<string, MetricChartType>
}

export function buildScorecardSnapshot(
  title: string,
  sourceName: string,
  aggregation: Aggregation,
  metrics: SnapshotMetric[],
  goals: SnapshotTargetGoal[] = [],
  monthlyTargets: SnapshotMonthlyTarget[] = [],
  businessEvents?: BusinessEventState,
  smoothing: ScorecardSmoothing = { window: 0, missingDatePolicy: 'leave' },
  options: ScorecardChartOptions = {}
): string {
  const cards = metrics.map(({ id, column, summary, chartTrend, currentValueMissing }, index) => {
    const metricId = id ?? column
    const target = options.metricTargets?.[metricId]
    const targetDescription = target ? metricTargetDescription(target, (chartTrend ?? summary.trend).map(point => point.value), formatValue) : null
    const targetStatus = target && targetDescription
      ? `<section class="metric-target-status metric-target-${targetDescription.status}"><strong>${escapeHtml(targetDescription.label)}</strong><span>${escapeHtml(target.name)} · ${target.direction === 'higher' ? '至少' : '至多'} ${formatValue(target.value)}</span><p>${targetDescription.current === null ? '暂无有效数据' : `最新有效值 ${formatValue(targetDescription.current)}`} · ${escapeHtml(targetDescription.detail)}</p></section>`
      : ''
    const current = currentValueMissing ? '暂无数据' : formatValue(summary.currentValue)
    const previous = summary.previousValue === null ? '无对比期数据' : formatValue(summary.previousValue)
    const change = summary.changePercent === null
      ? '无法计算变化'
      : summary.changePercent > 0
        ? `较对比期增长 +${summary.changePercent.toFixed(1)}%`
        : summary.changePercent < 0
          ? `较对比期下降 ${summary.changePercent.toFixed(1)}%`
          : '较对比期持平 0.0%'
    return `<article class="metric">
      <div class="metric-heading"><h2>${escapeHtml(column)}</h2><span>${aggregationLabel(aggregation)}</span></div>
      <p class="value">${current}</p>
      <p class="change">${escapeHtml(change)}</p>
      ${targetStatus}
      <div class="comparison"><span>${escapeHtml(summary.previousLabel)}</span><strong>${escapeHtml(previous)}</strong></div>
      ${renderChart(column, summary, chartTrend, aggregation, smoothing, businessEvents, [metricId, column], index, target, options.chartTypes?.[metricId] ?? 'line')}
    </article>`
  }).join('\n')
  const goalCards = goals.map(goal => {
    const periodLabel = goal.period === 'week' ? '本周' : '本月'
    const directionLabel = goal.direction === 'increase' ? '越高越好' : '越低越好'
    const methodLabel = goal.aggregation === 'sum' ? '求和' : goal.aggregation === 'count' ? '计数' : '平均值'
    const current = goal.current === null ? '暂无数据' : formatValue(goal.current)
    const gap = snapshotGapDescription(goal)
    const completion = goal.completionPercent === null ? '' : `<p class="goal-completion">完成进度 <strong>${Math.round(goal.completionPercent)}%</strong></p>`
    const targetLabel = goal.direction === 'decrease' ? '目标上限' : '目标值'
    return `<article class="goal-card" data-testid="goal-snapshot-${escapeHtml(goal.metricId)}-${goal.period}">
      <h3>${escapeHtml(goal.column)}</h3>
      <p class="goal-period">${periodLabel} · ${goal.periodStart} 至 ${goal.periodEnd} · ${directionLabel}</p>
      <p class="goal-method">统计口径：${methodLabel}</p>
      <dl><div><dt>当前值</dt><dd>${current}</dd></div><div><dt>${targetLabel}</dt><dd>${formatValue(goal.target)}</dd></div></dl>
      <p class="goal-gap">${gap}</p>${completion}
    </article>`
  }).join('\n')
  const goalSection = goalCards
    ? `<section class="goal-snapshot"><h2>指标目标进度</h2><div class="goal-grid">${goalCards}</div></section>`
    : ''
  const monthlyTargetCards = monthlyTargets.map(renderMonthlyTargetSnapshot).join('\n')
  const monthlyTargetSection = monthlyTargetCards
    ? `<section class="goal-snapshot"><h2>月度目标进度</h2><div class="goal-grid">${monthlyTargetCards}</div></section>`
    : ''
  const smoothingLabel = smoothing.window
    ? `${smoothing.window} 日移动平均 · 缺失日期${smoothing.missingDatePolicy === 'zero' ? '补零' : '留空'}`
    : '未启用移动平均'
  const smoothingMethod = smoothing.window
    ? `每日${aggregationLabel(aggregation)}后计算最近 ${smoothing.window} 个日历日的均值；缺失日期${smoothing.missingDatePolicy === 'zero' ? '按 0 计入分母' : '不参与分子和分母'}，窗口内实际参与天数见图表提示。`
    : '未启用移动平均。'

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} — MetricDeck CSV 指标报告</title>
  <style>
    :root{color-scheme:dark;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;background:#081020;color:#f8fafc}
    *{box-sizing:border-box}body{margin:0;padding:32px;background:radial-gradient(circle at 15% 0%,#13243b,#081020 55%);min-height:100vh}
    main{max-width:1440px;margin:auto}.masthead{display:flex;justify-content:space-between;align-items:end;gap:24px;margin-bottom:28px}
    h1{font-size:clamp(28px,4vw,42px);margin:4px 0 8px}.eyebrow,.meta,.period,.prior{color:#91a4bd}.eyebrow{font-size:12px;letter-spacing:.14em;text-transform:uppercase}
    .meta{text-align:right;font-size:13px;line-height:1.7}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px}
    .calculation-note{margin:-14px 0 18px;color:#91a4bd;font-size:12px;line-height:1.6;text-align:left}
    .metric{padding:22px;border:1px solid #263b54;border-radius:16px;background:rgba(15,28,47,.94);box-shadow:0 18px 42px #02061755;min-width:0}
    .metric-heading{display:flex;justify-content:space-between;align-items:center;margin:0 0 14px}.metric-heading h2{font-size:15px;font-weight:600;color:#a9bad0;margin:0}.metric-heading span{border:1px solid #263b54;border-radius:5px;padding:4px 6px;color:#91a4bd;font:700 9px ui-monospace,monospace}
    .value{font-size:38px;font-weight:720;letter-spacing:-.04em;margin:0 0 8px}
    .change{color:#22d3ee;font-size:14px;font-weight:650;margin:0 0 15px}.comparison{display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding-top:10px;border-top:1px solid #263b54;color:#91a4bd;font-size:10px}.comparison strong{color:#a9bad0;font-size:12px}
    .chart{width:100%;height:auto;display:block;margin-top:14px}.axis{stroke:#263b54;stroke-width:1}.line{fill:none;stroke:#22d3ee;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}.moving-average-series{fill:none;stroke:#fbbf24;stroke-width:3;stroke-dasharray:7 5;stroke-linecap:round;stroke-linejoin:round}.dot{fill:#818cf8}.average-hit{fill:transparent;stroke:transparent;pointer-events:all}
    .chart-legend{display:flex;gap:14px;margin:8px 0 0;color:#91a4bd;font-size:10px}.chart-legend span{display:inline-flex;align-items:center;gap:6px}.chart-key{display:inline-block;width:18px;border-top:3px solid #22d3ee}.chart-key.average{border-top:3px dashed #fbbf24}
    .metric-bar{fill:#22d3ee;opacity:.85}.metric-target-line{stroke:#fbbf24;stroke-width:2;stroke-dasharray:7 5}.metric-target-label{fill:#fbbf24;font-size:11px;font-weight:650;paint-order:stroke;stroke:#0f1c2f;stroke-width:4;stroke-linejoin:round}.metric-target-status{margin:14px 0;padding:12px;border:1px solid #475569;border-radius:8px;font-size:11px;line-height:1.6}.metric-target-status strong{display:block;color:#fbbf24}.metric-target-met strong,.metric-target-at strong{color:#34d399}.metric-target-status span{color:#a9bad0}.metric-target-status p{margin:4px 0 0;color:#cbd5e1}
    .chart-label{fill:#91a4bd;font-size:11px}.footer{margin-top:24px;color:#71839a;font-size:12px}
    .goal-snapshot{margin-top:24px}.goal-snapshot h2{font-size:19px}.goal-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:14px}
    .goal-card{padding:18px;border:1px solid #263b54;border-radius:14px;background:rgba(15,28,47,.94)}.goal-card h3{margin:0;font-size:15px}.goal-period,.goal-method{margin:5px 0;color:#91a4bd;font-size:10px}
    .goal-card dl{display:flex;justify-content:space-between;gap:12px;margin:12px 0 0}.goal-card dl div{display:grid;gap:4px}.goal-card dt{color:#91a4bd;font-size:10px}.goal-card dd{margin:0;font-size:14px;font-weight:700}
    .goal-gap{margin:12px 0 0;font-size:12px}.goal-completion{margin:8px 0 0;color:#91a4bd;font-size:11px}.goal-completion strong{color:#f8fafc}
    ${businessEventExportStyles}
    @media(max-width:650px){body{padding:18px}.masthead{align-items:start;flex-direction:column}.meta{text-align:left}}
  </style>
</head>
<body class="${businessEventBodyClass(businessEvents)}">
  <main>
    <header class="masthead"><div><div class="eyebrow">MetricDeck · CSV 指标卡</div><h1>${escapeHtml(title)}</h1><div class="meta">${escapeHtml(metrics[0]?.summary.currentLabel ?? '')}<br>${escapeHtml(metrics[0]?.summary.previousLabel ?? '')}</div></div>
      <div class="meta">数据来源：${escapeHtml(sourceName)}<br>指标算法：${aggregationLabel(aggregation)}<br>${escapeHtml(smoothingLabel)}<br>导出时间：${new Date().toLocaleString('zh-CN')}</div>
    </header>
    <p class="calculation-note">计算口径：${escapeHtml(smoothingMethod)}</p>
    <section class="grid">${cards}</section>
    ${goalSection}
    ${monthlyTargetSection}
    ${renderBusinessEventSection(businessEvents, Object.fromEntries(metrics.map(metric => [metric.id ?? metric.column, metric.column])))}
    <footer class="footer">本报告为独立 HTML 快照，可脱离 MetricDeck 和网络连接查看。</footer>
  </main>
  <script>${businessEventExportScript}</script>
</body>
</html>`
}

export function renderMonthlyTargetSnapshot(target: SnapshotMonthlyTarget): string {
  const { progress } = target
  const [year, month] = progress.month.split('-')
  const monthLabel = `${year}年${Number(month)}月`
  const actual = progress.actual === null ? '暂无数据' : formatValue(progress.actual)
  const result = progress.actual === null
    ? '暂无月度数据，无法计算与目标的差额。'
    : progress.remaining > 0
      ? `还差 ${formatValue(progress.remaining)}`
      : progress.exceeded > 0
        ? `超额完成 ${formatValue(progress.exceeded)}`
        : '已达到目标。'
  const completion = progress.completionPercent === null
    ? '暂无数据'
    : `${progress.completionPercent.toFixed(1)}%`
  const cutoff = progress.dataCutoffDate ?? '暂无符合条件的数据'
  const filterSummary = target.filterSummary ? `<p class="goal-method">业务筛选：${escapeHtml(target.filterSummary)}</p>` : ''
  return `<article class="goal-card" data-testid="monthly-target-snapshot-${escapeHtml(target.metricId)}-${escapeHtml(progress.month)}">
      <h3>${escapeHtml(target.column)}</h3>
      <p class="goal-period">${escapeHtml(monthLabel)} · ${escapeHtml(progress.periodStart)} 至 ${escapeHtml(progress.periodEnd)}</p>
      <p class="goal-method">统计口径：${aggregationLabel(target.aggregation)} · 数据截止日期：${escapeHtml(cutoff)}</p>
      ${filterSummary}
      <dl><div><dt>截至当前的实际值</dt><dd>${actual}</dd></div><div><dt>月度目标</dt><dd>${formatValue(progress.target)}</dd></div></dl>
      <p class="goal-gap">${result}</p><p class="goal-completion">完成率 <strong>${completion}</strong></p>
    </article>`
}

function snapshotGapDescription(goal: SnapshotTargetGoal): string {
  if (goal.current === null) return '暂无本期数据，无法计算与目标的差距。'
  const difference = Math.abs(goal.gap)
  if (goal.direction === 'decrease') {
    if (goal.gap > 0) return `超过上限 ${formatValue(difference)}`
    if (goal.gap < 0) return `已低于上限 ${formatValue(difference)}`
    return '已达到降低目标。'
  }
  if (goal.gap > 0) return `还差 ${formatValue(difference)}`
  if (goal.gap < 0) return `超额完成 ${formatValue(difference)}`
  return '已达到目标。'
}

function aggregationLabel(aggregation: Aggregation): string {
  if (aggregation === 'count') return '计数'
  if (aggregation === 'average') return '平均值'
  return '求和'
}

function renderChart(
  column: string,
  summary: MetricSummary,
  chartTrend: ScorecardTrendPoint[] | undefined,
  aggregation: Aggregation,
  smoothing: ScorecardSmoothing,
  businessEvents: BusinessEventState | undefined,
  metricIds: string[],
  chartIndex: number,
  target: MetricTarget | undefined,
  chartType: MetricChartType
): string {
  const points: ScorecardTrendPoint[] = chartTrend ?? summary.trend.map(point => ({
    date: point.label,
    label: point.label,
    value: point.value,
    movingAverage: null,
    daysIncluded: 1
  }))
  if (points.length === 0 && !target) return '<p class="prior">此日期范围内没有数据。</p>'
  const enabled = smoothing.window !== 0 && chartTrend !== undefined
  const values = points.flatMap(({ value, movingAverage }) => enabled ? [value, movingAverage] : [value])
    .filter((value): value is number => value !== null && Number.isFinite(value))
  const low = values.length ? Math.min(...values) : 0
  const high = values.length ? Math.max(...values) : 1
  const spread = high - low || Math.abs(high) || 1
  const scale = target || chartType === 'bar'
    ? metricTargetScale(values, target, chartType === 'bar')
    : { y: (value: number) => 176 - ((value - low) / spread) * 136 }
  const barWidth = Math.min(36, Math.max(1, 580 / Math.max(1, points.length) * .7))
  const coords = points.map((point, index) => {
    const x = chartType === 'bar' ? 30 + (index + .5) * 580 / points.length
      : points.length === 1 ? 320 : 30 + (index / (points.length - 1)) * 580
    const y = (value: number | null): number | null => value === null || !Number.isFinite(value) ? null : scale.y(value)
    return { x, rawY: y(point.value), averageY: y(enabled ? point.movingAverage : null) }
  })
  const line = snapshotPath(coords, 'rawY')
  const averageLine = enabled ? snapshotPath(coords, 'averageY') : ''
  const legend = enabled
    ? `<div class="chart-legend"><span><i class="chart-key"></i>原始每日${aggregationLabel(aggregation)}</span><span><i class="chart-key average"></i>${smoothing.window} 日移动平均</span></div>`
    : ''
  const start = points[0]?.label ?? points[0]?.date ?? ''
  const end = points.at(-1)?.label ?? points.at(-1)?.date ?? ''
  const markers = renderBusinessEventMarkers(
    businessEvents,
    points.map((point, index) => ({ date: point.date, x: coords[index]!.x })),
    { left: 30, right: 610 },
    { top: 40, bottom: 176 },
    metricIds,
    chartIndex
  )
  const dots = coords.map((point, index) => {
    const value = points[index]!
    const title = snapshotTooltip(value, smoothing)
    return `${chartType === 'bar' || point.rawY === null ? '' : `<circle class="dot" cx="${point.x}" cy="${point.rawY}" r="4"><title>${escapeHtml(title)}</title></circle>`}${point.averageY === null ? '' : `<circle class="average-hit" cx="${point.x}" cy="${point.averageY}" r="7"><title>${escapeHtml(title)}</title></circle>`}`
  }).join('')
  const series = chartType === 'bar'
    ? coords.map((point, index) => point.rawY === null ? '' : `<rect class="metric-bar" x="${point.x - barWidth / 2}" y="${Math.min(point.rawY, scale.y(0))}" width="${barWidth}" height="${Math.max(1, Math.abs(point.rawY - scale.y(0)))}" rx="2"><title>${escapeHtml(snapshotTooltip(points[index]!, smoothing))}</title></rect>`).join('')
    : `<path class="line" d="${line}"/>`
  const targetLine = target ? `<g class="metric-target"><line class="metric-target-line" x1="30" y1="${scale.y(target.value)}" x2="610" y2="${scale.y(target.value)}"/><text class="metric-target-label" x="606" y="${scale.y(target.value) - 7}" text-anchor="end">${escapeHtml(target.name)} · ${target.direction === 'higher' ? '≥' : '≤'} ${formatValue(target.value)}</text></g>` : ''
  const noData = coords.some(point => point.rawY !== null) ? '' : '<p class="prior">此日期范围内没有有效数据，暂无达标状态。</p>'
  return `${legend}<svg class="chart" viewBox="0 0 640 220" role="img" aria-label="${escapeHtml(column)} 趋势图">
    <line class="axis" x1="30" y1="40" x2="610" y2="40"/><line class="axis" x1="30" y1="108" x2="610" y2="108"/><line class="axis" x1="30" y1="176" x2="610" y2="176"/>
    ${series}${enabled ? `<path class="moving-average-series" d="${averageLine}"/>` : ''}${dots}${markers}${targetLine}
    <text class="chart-label" x="30" y="207">${escapeHtml(start)}</text><text class="chart-label" x="610" y="207" text-anchor="end">${escapeHtml(end)}</text>
  </svg>${noData}`
}

function snapshotPath(
  coordinates: Array<{ x: number; rawY: number | null; averageY: number | null }>,
  key: 'rawY' | 'averageY'
): string {
  let open = false
  return coordinates.flatMap((point) => {
    const y = point[key]
    if (y === null) {
      open = false
      return []
    }
    const command = `${open ? 'L' : 'M'}${point.x},${y}`
    open = true
    return [command]
  }).join(' ')
}

function snapshotTooltip(point: ScorecardTrendPoint, smoothing: ScorecardSmoothing): string {
  const original = point.value === null || !Number.isFinite(point.value) ? '缺失' : formatValue(point.value)
  if (!smoothing.window) return `${point.date} · 原值：${original}`
  const average = point.movingAverage === null || !Number.isFinite(point.movingAverage) ? '暂无' : formatValue(point.movingAverage)
  return `${point.date} · 原值：${original} · ${smoothing.window} 日移动平均：${average} · 参与计算：${point.daysIncluded} 天`
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]!)
}
