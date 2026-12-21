import type { PeriodComparisonStatus, PeriodDataCoverage } from './calculations'
export type { PeriodDataCoverage } from './calculations'

export interface PeriodComparisonExportGroup {
  value: string
  currentValue: number
  previousValue: number
  change: number
  changePercent: number | null
  changeStatus: PeriodComparisonStatus
  changePercentStatus: PeriodComparisonStatus
}

export interface PeriodComparisonExportData {
  title: string
  metricLabel: string
  aggregationLabel: string
  dimension: string
  currentRange: string
  previousRange: string
  currentTotal: number | null
  previousTotal: number | null
  change: number | null
  changePercent: number | null
  changeStatus: PeriodComparisonStatus
  changePercentStatus: PeriodComparisonStatus
  groups: PeriodComparisonExportGroup[]
  currentCoverage?: PeriodDataCoverage
  previousCoverage?: PeriodDataCoverage
  businessFilter?: string
}

export interface PeriodComparisonCsvRow {
  metricLabel: string
  currentRange: string
  previousRange: string
  currentTotal: number | null
  previousTotal: number | null
  change: number | null
  changePercent: number | null
  changeStatus: PeriodComparisonStatus
  changePercentStatus: PeriodComparisonStatus
}

export interface DashboardAnalysisSnapshotData {
  dashboardTitle: string
  generatedAt: string
  filters: Array<{ label: string; value: string }>
  currentRange: string
  previousRange: string
  metrics: Array<{
    label: string
    description: string
    currentValue: string
    previousValue: string
    difference: string
    percentChange: string
    notes: string[]
  }>
}

const numberFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]!)
}

function csvCell(value: string | number): string {
  const rawText = String(value)
  const text = typeof value === 'string' && /^[\t\r=+\-@]/.test(rawText) ? `'${rawText}` : rawText
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function formatValue(value: number | null): string {
  return value !== null && Number.isFinite(value) ? numberFormat.format(value) : '无数据'
}

function formatChange(value: number | null, status: PeriodComparisonStatus): string {
  if (status === 'no-data') return '无数据'
  if (status === 'not-comparable') return '不可比较'
  if (value === null || !Number.isFinite(value)) return '无数据'
  return `${value > 0 ? '+' : ''}${formatValue(value)}`
}

function formatPercent(value: number | null, status: PeriodComparisonStatus, baseline: number | null): string {
  if (status === 'no-data') return '无数据'
  if (status === 'not-comparable') return baseline === 0 ? '不适用（对照值为 0）' : '不可比较'
  if (value === null || !Number.isFinite(value)) return '无数据'
  return `${value > 0 ? '+' : ''}${numberFormat.format(value)}%`
}

/** 生成包含每个可见指标总值对比的 CSV。 */
export function buildPeriodComparisonCsv(rows: PeriodComparisonCsvRow[]): string {
  const csvRows: Array<Array<string | number>> = [
    ['指标', '本期范围', '对照期范围', '本期值', '对照期值', '绝对变化', '变化百分比'],
    ...rows.map(row => [
      row.metricLabel,
      row.currentRange,
      row.previousRange,
      row.currentTotal === null ? '无数据' : row.currentTotal,
      row.previousTotal === null ? '无数据' : row.previousTotal,
      row.change === null ? (row.changeStatus === 'not-comparable' ? '不可比较' : '无数据') : row.change,
      row.changePercent === null
        ? row.changePercentStatus === 'no-data'
          ? '无数据'
          : row.changeStatus !== 'not-comparable' && row.previousTotal === 0
            ? '不适用（对照值为 0）'
            : '不可比较'
        : row.changePercent
    ])
  ]
  return `\uFEFF${csvRows.map(row => row.map(csvCell).join(',')).join('\r\n')}`
}

function statusNote(data: PeriodComparisonExportData): string {
  if (data.changeStatus === 'no-data') {
    return '<p class="notice">本期和对照期均没有可计算的指标值，差额和变化百分比均无数据。</p>'
  }
  if (data.changeStatus === 'not-comparable' && data.currentTotal === null) {
    return '<p class="notice">本期没有可计算的指标值，无法比较两期变化。</p>'
  }
  if (data.changeStatus === 'not-comparable') {
    return '<p class="notice">对照期没有可计算的指标值，无法比较两期变化。</p>'
  }
  if (data.changePercentStatus === 'not-comparable') {
    return '<p class="notice">对照期值为 0，变化百分比不适用。</p>'
  }
  return ''
}

function coverageMarkup(data: PeriodComparisonExportData): string {
  if (!data.currentCoverage && !data.previousCoverage) return ''

  const coverageCard = (label: string, coverage: PeriodDataCoverage | undefined) => {
    if (!coverage) return `<article class="period"><span>${label}</span><strong>未提供覆盖数据</strong></article>`
    return `<article class="period"><span>${label}</span><strong>日历 ${coverage.calendarDays} 天 · 有记录 ${coverage.recordedDays} 天 · 有效值 ${coverage.validDays} 天 · 缺失指标值 ${coverage.missingValues} 条</strong></article>`
  }

  return `<section class="panel" aria-label="数据覆盖情况">
      <div class="panel-head"><div><h2>数据覆盖情况</h2><p>有记录天数指至少存在一条记录的日期；有效值天数指至少存在一条有效指标值的日期。</p></div></div>
      <div class="periods">${coverageCard('本期', data.currentCoverage)}${coverageCard('对照期', data.previousCoverage)}</div>
    </section>`
}

function chartMarkup(data: PeriodComparisonExportData): string {
  if (!data.groups.length) return '<p class="empty">所选日期范围内没有可展示的分组数据。</p>'

  const width = Math.max(900, data.groups.length * 112)
  const height = 380
  const baseline = 178
  const barLimit = 116
  const chartValues = data.groups.flatMap(group => [group.currentValue, group.previousValue])
    .filter(Number.isFinite)
  const maxAbs = chartValues.reduce((maximum, value) => Math.max(maximum, Math.abs(value)), 0) || 1
  const slot = width / data.groups.length
  const barWidth = Math.min(30, Math.max(12, slot * 0.24))
  const gap = Math.min(8, Math.max(3, slot * 0.06))
  const bars = data.groups.map((group, index) => {
    const center = slot * (index + 0.5)
    const left = center - barWidth - gap / 2
    const right = center + gap / 2
    const current = Number.isFinite(group.currentValue) ? group.currentValue : 0
    const previous = Number.isFinite(group.previousValue) ? group.previousValue : 0
    const currentHeight = Math.abs(current) / maxAbs * barLimit
    const previousHeight = Math.abs(previous) / maxAbs * barLimit
    const currentY = current < 0 ? baseline : baseline - currentHeight
    const previousY = previous < 0 ? baseline : baseline - previousHeight
    const label = escapeHtml(group.value)
    return `<g>
      <rect class="current-bar" x="${left.toFixed(2)}" y="${currentY.toFixed(2)}" width="${barWidth.toFixed(2)}" height="${currentHeight.toFixed(2)}" rx="3"><title>${label} · 本期：${escapeHtml(formatValue(current))}</title></rect>
      <rect class="previous-bar" x="${right.toFixed(2)}" y="${previousY.toFixed(2)}" width="${barWidth.toFixed(2)}" height="${previousHeight.toFixed(2)}" rx="3"><title>${label} · 对照期：${escapeHtml(formatValue(previous))}</title></rect>
      <text class="category" x="${center.toFixed(2)}" y="${height - 28}" text-anchor="middle">${label}</text>
    </g>`
  }).join('')

  return `<div class="chart-scroll"><svg class="comparison-chart" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(data.dimension)}分组本期与对照期并排柱状图">
    <line class="gridline" x1="0" y1="62" x2="${width}" y2="62" />
    <line class="gridline" x1="0" y1="120" x2="${width}" y2="120" />
    <line class="zero-line" x1="0" y1="${baseline}" x2="${width}" y2="${baseline}" />
    <line class="gridline" x1="0" y1="236" x2="${width}" y2="236" />
    <line class="gridline" x1="0" y1="294" x2="${width}" y2="294" />
    ${bars}
  </svg></div>`
}

function groupRows(data: PeriodComparisonExportData): string {
  if (!data.groups.length) return '<tr><td colspan="5" class="empty-cell">没有可展示的分组数据。</td></tr>'
  return data.groups.map(group => {
    const value = escapeHtml(group.value)
    const percentage = formatPercent(group.changePercent, group.changePercentStatus, group.previousValue)
    const status = group.previousValue === 0 && group.currentValue !== 0
      ? '另一期间为 0'
      : group.currentValue === 0 && group.previousValue !== 0
        ? '本期为 0'
        : ''
    const statusLabel = status ? `<small>${status}</small>` : ''
    return `<tr>
      <th scope="row">${value}${statusLabel}</th>
      <td>${escapeHtml(formatValue(group.currentValue))}</td>
      <td>${escapeHtml(formatValue(group.previousValue))}</td>
      <td class="${group.change >= 0 ? 'positive' : 'negative'}">${escapeHtml(formatChange(group.change, group.changeStatus))}</td>
      <td>${escapeHtml(percentage)}</td>
    </tr>`
  }).join('')
}

/** 生成可离线打开的完整 HTML 周期比较报告，不引用外部资源或脚本。 */
export function buildPeriodComparisonHtml(data: PeriodComparisonExportData): string {
  const title = escapeHtml(data.title)
  const metricLabel = escapeHtml(data.metricLabel)
  const aggregationLabel = escapeHtml(data.aggregationLabel)
  const dimension = escapeHtml(data.dimension)
  const currentPercent = formatPercent(data.changePercent, data.changePercentStatus, data.previousTotal)
  const note = statusNote(data)
  const businessFilter = data.businessFilter === undefined
    ? ''
    : `<p class="meta">业务筛选：${escapeHtml(data.businessFilter)}</p>`
  const groupSummary = data.groups.length
    ? `按${dimension}展开 ${data.groups.length} 个分组；仅一期间有值的分组仍保留在表格和图表中，另一期间显示为 0。`
    : '所选日期范围内没有可展示的分组数据。'

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · 周期比较报告</title>
  <style>
    :root{color-scheme:dark;--bg:#08111f;--panel:#101d2e;--line:#24364c;--muted:#9aacc2;--text:#edf4ff;--cyan:#38d6e7;--blue:#7995ff;--green:#52dda1;--red:#ff7788}
    *{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at 12% 0%,#152740 0,transparent 34%),var(--bg);color:var(--text);font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;padding:32px}
    main{max-width:1120px;margin:0 auto}.eyebrow{margin:0;color:var(--cyan);font-size:12px;font-weight:700;letter-spacing:.12em}h1{margin:4px 0 8px;font-size:clamp(26px,4vw,40px)}h2{margin:0;font-size:18px}.meta,.muted{color:var(--muted)}.meta{margin:0 0 24px}
    .periods,.summary{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.period,.stat,.panel{border:1px solid var(--line);border-radius:14px;background:rgba(16,29,46,.94);padding:18px}.period span,.stat span{display:block;color:var(--muted);font-size:12px}.period strong{display:block;margin-top:6px;font-size:16px}.summary{grid-template-columns:repeat(3,minmax(0,1fr));margin:14px 0}.stat strong{display:block;margin-top:6px;font-size:25px}.stat.change strong{color:var(--green)}.stat.change.negative strong{color:var(--red)}.notice{margin:14px 0;padding:12px 14px;border-left:3px solid #ffca76;background:#312719;color:#ffe3ad;border-radius:5px}
    .panel{margin-top:18px}.panel-head{display:flex;align-items:end;justify-content:space-between;gap:12px;margin-bottom:14px}.panel-head p{margin:4px 0 0;color:var(--muted);font-size:13px}.legend{display:flex;gap:16px;color:var(--muted);font-size:12px;white-space:nowrap}.legend i{display:inline-block;width:9px;height:9px;margin-right:5px;border-radius:2px}.legend .current{background:var(--cyan)}.legend .previous{background:var(--blue)}.chart-scroll{overflow-x:auto}.comparison-chart{display:block;height:auto;max-height:470px}.gridline{stroke:#24364c;stroke-width:1;stroke-dasharray:4 5}.zero-line{stroke:#71849c;stroke-width:1}.current-bar{fill:var(--cyan)}.previous-bar{fill:var(--blue)}.category{fill:#c3d0df;font-size:12px}.empty{color:var(--muted);padding:18px 0}
    table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:12px 10px;border-bottom:1px solid var(--line);text-align:right}thead th{color:var(--muted);font-size:12px;font-weight:600}th:first-child,td:first-child{text-align:left}tbody th{font-weight:600}tbody small{display:block;color:var(--muted);font-weight:400;font-size:11px}.positive{color:var(--green)}.negative{color:var(--red)}.empty-cell{text-align:center;color:var(--muted)}footer{padding:22px 4px;color:var(--muted);font-size:12px}
    @media(max-width:680px){body{padding:18px 12px}.periods,.summary{grid-template-columns:1fr}.panel{padding:13px}.panel-head{align-items:start;flex-direction:column}.legend{white-space:normal}table{min-width:650px}.table-scroll{overflow-x:auto}}
    @media print{body{color:#172235;background:#fff;padding:0}.period,.stat,.panel{background:#fff;border-color:#cbd5e1;break-inside:avoid}.meta,.muted,.period span,.stat span,.panel-head p,footer,tbody small{color:#53657c}.eyebrow{color:#087c8d}.chart-scroll{overflow:visible}.comparison-chart{max-height:none}.current-bar{fill:#008b9b}.previous-bar{fill:#536dd2}.gridline{stroke:#d6deea}.zero-line{stroke:#68778b}.category{fill:#243448}.positive{color:#087d55}.negative{color:#bd334a}.notice{background:#fff7e8;color:#664b12}}
  </style>
</head>
<body>
  <main>
    <p class="eyebrow">METRICDECK · 周期比较</p>
    <h1>${title}</h1>
    <p class="meta">指标：${metricLabel} · 聚合方式：${aggregationLabel}</p>
    ${businessFilter}
    <section class="periods" aria-label="比较的日期范围">
      <article class="period"><span>本期</span><strong>${escapeHtml(data.currentRange)}</strong></article>
      <article class="period"><span>对照期</span><strong>${escapeHtml(data.previousRange)}</strong></article>
    </section>
    ${coverageMarkup(data)}
    <p class="notice">统计仅使用已有且指标值有效的记录；未记录日期或缺失指标值不补零、不折算。即使没有业务筛选，日期范围内也可能没有记录。</p>
    <section class="summary" aria-label="指标汇总">
      <article class="stat"><span>本期值</span><strong>${escapeHtml(formatValue(data.currentTotal))}</strong></article>
      <article class="stat"><span>对照期值</span><strong>${escapeHtml(formatValue(data.previousTotal))}</strong></article>
      <article class="stat change ${data.change !== null && data.change < 0 ? 'negative' : ''}"><span>绝对变化</span><strong>${escapeHtml(formatChange(data.change, data.changeStatus))}</strong></article>
    </section>
    <section class="panel" aria-label="变化百分比">
      <h2>变化百分比</h2>
      <p class="muted">${escapeHtml(currentPercent)}</p>
    </section>
    ${note}
    <section class="panel" aria-label="分组并排柱状图">
      <div class="panel-head"><div><h2>${dimension}分组比较</h2><p>${escapeHtml(groupSummary)}</p></div><div class="legend"><span><i class="current"></i>本期</span><span><i class="previous"></i>对照期</span></div></div>
      ${chartMarkup(data)}
    </section>
    <section class="panel" aria-label="分组比较明细">
      <div class="panel-head"><div><h2>分组明细</h2><p>按绝对差额排序；比例以各分组对照期值为基数。</p></div></div>
      <div class="table-scroll"><table>
        <thead><tr><th scope="col">${dimension}</th><th scope="col">本期</th><th scope="col">对照期</th><th scope="col">差额</th><th scope="col">变化百分比</th></tr></thead>
        <tbody>${groupRows(data)}</tbody>
      </table></div>
    </section>
    <footer>本报告为独立离线 HTML 文件，可在浏览器中打开或打印。</footer>
  </main>
</body>
</html>`
}

export function buildDashboardAnalysisSnapshotHtml(data: DashboardAnalysisSnapshotData): string {
  const title = escapeHtml(data.dashboardTitle)
  const filters = data.filters.length
    ? `<dl class="filters">${data.filters.map(filter => `<div data-testid="snapshot-filter"><dt>${escapeHtml(filter.label)}</dt><dd>${escapeHtml(filter.value)}</dd></div>`).join('')}</dl>`
    : '<p class="muted">未设置筛选条件。</p>'
  const metrics = data.metrics.length
    ? data.metrics.map(metric => `<article class="metric" data-testid="snapshot-metric">
        <h2>${escapeHtml(metric.label)}</h2>
        <p class="description">${escapeHtml(metric.description)}</p>
        <dl class="values">
          <div><dt>本期值</dt><dd data-testid="current-value">${escapeHtml(metric.currentValue)}</dd></div>
          <div><dt>对照期值</dt><dd data-testid="previous-value">${escapeHtml(metric.previousValue)}</dd></div>
          <div><dt>绝对变化</dt><dd data-testid="difference">${escapeHtml(metric.difference)}</dd></div>
          <div><dt>变化百分比</dt><dd data-testid="percent-change">${escapeHtml(metric.percentChange)}</dd></div>
        </dl>
        ${metric.notes.length ? `<div class="notes">${metric.notes.map(note => `<p>${escapeHtml(note)}</p>`).join('')}</div>` : ''}
      </article>`).join('')
    : '<p class="empty">当前看板没有可展示的指标。</p>'

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · 离线分析快照</title>
  <style>
    :root{color-scheme:dark;--bg:#08111f;--panel:#101d2e;--line:#24364c;--muted:#a7b7cb;--text:#edf4ff;--accent:#38d6e7}
    *{box-sizing:border-box}body{margin:0;padding:32px;background:var(--bg);color:var(--text);font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:1120px;margin:0 auto}h1,h2,p,dl,dd{margin:0}h1{margin:6px 0 10px;font-size:clamp(26px,4vw,40px);line-height:1.3}h2{font-size:20px;line-height:1.4}.eyebrow{color:var(--accent);font-size:12px;font-weight:700;letter-spacing:.08em}.meta,.muted,.description,dt{color:var(--muted)}.notice{margin-top:16px;padding:14px 16px;border:1px solid #725b32;border-radius:10px;background:#2c2519;color:#ffe2a8}
    .panel,.metric{margin-top:20px;padding:22px;border:1px solid var(--line);border-radius:14px;background:var(--panel);overflow-wrap:anywhere}.panel h2{margin-bottom:16px;font-size:17px}.filters,.periods,.values{display:grid;gap:18px}.filters{grid-template-columns:repeat(auto-fit,minmax(190px,1fr))}.filters dt,.periods dt,.values dt{font-size:13px}.filters dd,.periods dd{margin-top:4px;font-weight:600;white-space:pre-wrap}.periods{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:22px;padding-top:18px;border-top:1px solid var(--line)}.metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-top:20px}.metric{margin-top:0;min-width:0}.description{margin-top:8px;white-space:pre-wrap}.values{grid-template-columns:repeat(2,minmax(0,1fr));margin-top:22px}.values dd{margin-top:5px;font-size:22px;font-weight:700;font-variant-numeric:tabular-nums;white-space:pre-wrap}.notes{margin-top:20px;padding-top:14px;border-top:1px solid var(--line);color:var(--muted);font-size:13px}.notes p{white-space:pre-wrap}.notes p+p{margin-top:8px}.empty{grid-column:1/-1;padding:24px;border:1px solid var(--line);border-radius:14px;color:var(--muted)}footer{padding:24px 2px;color:var(--muted);font-size:12px}
    @media(max-width:700px){body{padding:20px 12px}.metrics,.periods,.filters{grid-template-columns:1fr}.panel,.metric{padding:18px}.values dd{font-size:20px}}
    @media print{body{padding:0;background:#fff;color:#172235;--line:#cbd5e1;--muted:#53657c}.panel,.metric{background:#fff;break-inside:avoid}.eyebrow{color:#087c8d}.notice{background:#fff7e8;color:#664b12;border-color:#d8bd82}.metrics{display:block}.metric+.metric{margin-top:20px}footer{color:#53657c}}
  </style>
</head>
<body>
  <main>
    <header>
      <p class="eyebrow">METRICDECK · 离线分析快照</p>
      <h1 data-testid="snapshot-dashboard-title">${title}</h1>
      <p class="meta">生成时间：<span data-testid="snapshot-generated-at">${escapeHtml(data.generatedAt)}</span></p>
      <p class="notice">这是生成时的静态快照，不会自动更新。筛选条件、比较范围和指标结果均保留为生成时的状态。</p>
    </header>
    <section class="panel" aria-label="筛选条件与比较范围">
      <h2>筛选条件与比较范围</h2>
      ${filters}
      <dl class="periods">
        <div><dt>本期范围</dt><dd data-testid="snapshot-current-range">${escapeHtml(data.currentRange)}</dd></div>
        <div><dt>对照期范围</dt><dd data-testid="snapshot-previous-range">${escapeHtml(data.previousRange)}</dd></div>
      </dl>
    </section>
    <section class="metrics" aria-label="指标分析结果">${metrics}</section>
    <footer>本文件可直接在浏览器中离线打开，无需联网；页面仅展示导出时的分析结果。</footer>
  </main>
</body>
</html>`
}
