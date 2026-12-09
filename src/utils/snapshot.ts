import type { DashboardDataset, ThemeMode } from '../types/dashboard'
import { calculateGoalProgress } from '../features/metric-goals/data/goal'
import type { MetricGoal } from '../features/metric-goals/data/goal'
import {
  businessEventBodyClass,
  businessEventExportScript,
  businessEventExportStyles,
  renderBusinessEventSection
} from '../features/business-event-annotations/export'

/**
 * Serialize all SVG chart primitives within a root container into a standalone Vector Snapshot SVG.
 */
export function buildCombinedSvgSnapshot(dataset: DashboardDataset, theme: ThemeMode): string {
  const isDark = theme === 'cyber-dark'
  const bg = isDark ? '#070D19' : '#F8FAFC'
  const cardBg = isDark ? '#0F172A' : '#FFFFFF'
  const border = isDark ? '#1E293B' : '#E2E8F0'
  const fg = isDark ? '#F8FAFC' : '#0F172A'
  const muted = isDark ? '#94A3B8' : '#64748B'
  const accent = isDark ? '#22D3EE' : '#0284C7'

  const kpiCardsSvg = dataset.kpis
    .slice(0, 4)
    .map((kpi, idx) => {
      const x = 40 + idx * 465
      const y = 110
      const sign = kpi.deltaPercent >= 0 ? '+' : ''
      const formatted = kpi.value === null ? '暂无数据' : kpi.value.toLocaleString('zh-CN', {
        minimumFractionDigits: kpi.decimals ?? 0,
        maximumFractionDigits: kpi.decimals ?? 1
      })
      return `
        <g transform="translate(${x}, ${y})">
          <rect width="445" height="128" rx="12" fill="${cardBg}" stroke="${border}" stroke-width="1.5"/>
          <text x="24" y="38" fill="${muted}" font-family="system-ui, sans-serif" font-size="15" font-weight="600">${escapeXml(kpi.label)}</text>
          <text x="24" y="88" fill="${fg}" font-family="system-ui, sans-serif" font-size="36" font-weight="700">${escapeXml(formatted)} <tspan font-size="16" fill="${muted}">${escapeXml(kpi.unit)}</tspan></text>
          <text x="24" y="112" fill="${accent}" font-family="system-ui, sans-serif" font-size="13" font-weight="600">${sign}${kpi.deltaPercent.toFixed(1)}% 较上一期间</text>
        </g>
      `
    })
    .join('\n')

  const cellsSvg = dataset.spatialCells
    .slice(0, 12)
    .map((cell, idx) => {
      const col = idx % 4
      const row = Math.floor(idx / 4)
      const x = 40 + col * 465
      const y = 275 + row * 155
      const barWidth = Math.round((Math.min(100, Math.max(0, cell.utilization)) / 100) * 395)
      const barColor =
        cell.utilization >= 90 ? '#F43F5E' : cell.utilization >= 76 ? '#F59E0B' : '#22D3EE'

      return `
        <g transform="translate(${x}, ${y})">
          <rect width="445" height="138" rx="10" fill="${cardBg}" stroke="${border}" stroke-width="1.2"/>
          <text x="22" y="34" fill="${accent}" font-family="monospace" font-size="13" font-weight="700">${escapeXml(cell.code)} · ${escapeXml(cell.zone)}</text>
          <text x="22" y="62" fill="${fg}" font-family="system-ui, sans-serif" font-size="18" font-weight="700">${escapeXml(cell.name)}</text>
          <text x="420" y="62" text-anchor="end" fill="${fg}" font-family="monospace" font-size="20" font-weight="700">${cell.utilization.toFixed(1)}%</text>
          <rect x="22" y="84" width="395" height="10" rx="5" fill="${border}"/>
          <rect x="22" y="84" width="${barWidth}" height="10" rx="5" fill="${barColor}"/>
          <text x="22" y="118" fill="${muted}" font-family="system-ui, sans-serif" font-size="13">${escapeXml(cell.capacityLabel)} · 负载 ${cell.loadValue} ${escapeXml(cell.loadUnit)}</text>
        </g>
      `
    })
    .join('\n')

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" width="1920" height="1080">
  <rect width="1920" height="1080" fill="${bg}"/>
  <text x="40" y="54" fill="${fg}" font-family="system-ui, sans-serif" font-size="28" font-weight="800">${escapeXml(dataset.title)}</text>
  <text x="40" y="82" fill="${muted}" font-family="system-ui, sans-serif" font-size="15">${escapeXml(dataset.subtitle)} · 数据快照 ${escapeXml(dataset.updatedAt)}</text>
  <text x="1880" y="54" text-anchor="end" fill="${accent}" font-family="monospace" font-size="15" font-weight="700">${escapeXml(dataset.organizationTag)} · MetricDeck 工作台</text>
  ${kpiCardsSvg}
  ${cellsSvg}
  <text x="40" y="1048" fill="${muted}" font-family="monospace" font-size="13">由 MetricDeck 指标工作台生成</text>
</svg>`
}

/**
 * Generate a self-contained offline HTML report snapshot embedding current CSS variables and rendered stage markup.
 */
export function buildHtmlSnapshotDocument(
  stageMarkup: string,
  dataset: DashboardDataset,
  theme: ThemeMode,
  goals: MetricGoal[] = []
): string {
  const isDark = theme === 'cyber-dark'
  const bg = isDark ? '#060b16' : '#f1f5f9'
  const text = isDark ? '#f8fafc' : '#0f172a'
  const goalCards = goals.flatMap(goal => {
    const metric = dataset.kpis.find(item => item.id === goal.metricId)
    if (!metric) return []
    const progress = calculateGoalProgress(
      goal,
      metric.value,
      metric.observations ?? [],
      undefined,
      metric.cumulative ?? false
    )
    const periodLabel = goal.period === 'week' ? '本周' : '本月'
    const directionLabel = goal.direction === 'increase' ? '越高越好' : '越低越好'
    const current = progress.current === null ? '暂无数据' : `${formatSnapshotAmount(progress.current, metric.decimals)} ${escapeXml(metric.unit)}`
    const target = `${formatSnapshotAmount(progress.target, metric.decimals)} ${escapeXml(metric.unit)}`
    const gap = snapshotGapDescription(goal.direction, progress.gap, progress.current !== null, metric.unit, metric.decimals)
    const completion = progress.completionPercent === null
      ? ''
      : `<p class="goal-completion">完成进度 <strong>${Math.round(progress.completionPercent)}%</strong></p>`
    const method = metric.aggregation === 'sum'
      ? '求和'
      : metric.aggregation === 'count'
        ? '计数'
        : metric.aggregation === 'average'
          ? '平均值'
          : '沿用现有指标口径'
    const calculationLabel = metric.cumulative && metric.aggregation
      ? `${method}，按本期累计值差计算`
      : metric.cumulative
        ? '累计值按本期起点差计算'
        : method
    const targetPosition = progress.current === null ? 50 : snapshotRulerPosition(progress.target, progress.current)
    const currentPosition = progress.current === null ? 50 : snapshotRulerPosition(progress.current, progress.target)
    const ruler = progress.current === null
      ? ''
      : `<div class="goal-ruler" role="img" aria-label="${escapeXml(metric.label)} 当前值 ${formatSnapshotAmount(progress.current, metric.decimals)} ${escapeXml(metric.unit)}，目标线 ${target}"><i class="goal-ruler-track"></i><i class="goal-target-line" style="left:${targetPosition}%"></i><i class="goal-current-marker" style="left:${currentPosition}%"></i></div><p class="goal-ruler-legend"><span>当前值 ${formatSnapshotAmount(progress.current, metric.decimals)} ${escapeXml(metric.unit)}</span><span>目标线 ${target}</span></p>`
    return `<article class="goal-card"><h3>${escapeXml(metric.label)}</h3><p class="goal-period">${periodLabel} · ${progress.periodStart} 至 ${progress.periodEnd} · ${directionLabel}</p><p class="goal-method">统计口径：${escapeXml(calculationLabel)}</p><dl><div><dt>当前值</dt><dd>${current}</dd></div><div><dt>目标值</dt><dd>${target}</dd></div></dl>${ruler}<p class="goal-gap">${gap}</p>${completion}</article>`
  }).join('')
  const goalSection = goalCards
    ? `<section class="goal-snapshot"><h2>指标目标进度</h2><p class="goal-note">以下数值按导出时的指标计算结果生成。</p><div class="goal-grid">${goalCards}</div></section>`
    : ''

  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="${theme}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeXml(dataset.title)} — MetricDeck 离线快照</title>
  <style>
    body {
      margin: 0;
      padding: 24px;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: ${bg};
      color: ${text};
    }
    .snapshot-banner {
      max-width: 1600px;
      margin: 0 auto 20px;
      padding: 16px 20px;
      border-radius: 12px;
      border: 1px solid rgba(148, 163, 184, 0.25);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .snapshot-stage svg { display: block; width: 100%; height: auto; }
    .snapshot-stage {
      max-width: 1600px;
      margin: 0 auto;
      overflow-x: auto;
    }
    .goal-snapshot { max-width: 1600px; margin: 24px auto 0; }
    .goal-snapshot h2 { margin: 0 0 5px; font-size: 20px; }
    .goal-note,.goal-period,.goal-card dt { color: #94a3b8; }
    .goal-note { margin: 0 0 12px; font-size: 12px; }
    .goal-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,260px),1fr)); gap: 12px; }
    .goal-card { padding: 16px; border: 1px solid rgba(148,163,184,.25); border-radius: 10px; background: rgba(15,23,42,.7); }
    .goal-card h3 { margin: 0; font-size: 15px; }
    .goal-period { margin: 5px 0 12px; font-size: 11px; }
    .goal-method { margin: -7px 0 12px; color: #94a3b8; font-size: 10px; }
    .goal-card dl { display: flex; justify-content: space-between; gap: 12px; margin: 0; }
    .goal-card dl div { display: grid; gap: 4px; }
    .goal-card dt { font-size: 10px; }
    .goal-card dd { margin: 0; font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .goal-ruler { position: relative; height: 12px; margin-top: 8px; }
    .goal-ruler-track { position: absolute; top: 5px; left: 4%; right: 4%; height: 2px; border-radius: 2px; background: rgba(148,163,184,.28); }
    .goal-target-line,.goal-current-marker { position: absolute; z-index: 1; transform: translateX(-50%); }
    .goal-target-line { top: 0; height: 12px; border-left: 2px dashed #f59e0b; }
    .goal-current-marker { top: 2px; width: 8px; height: 8px; border: 2px solid #0f172a; border-radius: 50%; background: #22d3ee; }
    .goal-ruler-legend { display: flex; justify-content: space-between; gap: 10px; margin: 0; color: #94a3b8; font-size: 9px; font-variant-numeric: tabular-nums; }
    .goal-gap { margin: 12px 0 0; font-size: 12px; }
    .goal-completion { margin: 8px 0 0; font-size: 12px; color: #94a3b8; }
    .goal-completion strong { color: inherit; }
    ${businessEventExportStyles}
    .business-event-section { max-width: 1600px; margin: 24px auto 0; }
  </style>
</head>
<body class="${businessEventBodyClass(dataset.businessEvents)}">
  <div class="snapshot-banner">
    <div>
      <strong>${escapeXml(dataset.title)}</strong>
      <div style="font-size: 13px; opacity: 0.75;">${escapeXml(dataset.subtitle)}</div>
    </div>
      <div style="font-family: monospace; font-size: 13px;">导出时间：${escapeXml(dataset.updatedAt)}</div>
  </div>
  <div class="snapshot-stage">${stageMarkup}</div>
  ${goalSection}
  ${renderBusinessEventSection(dataset.businessEvents, Object.fromEntries(dataset.kpis.map(metric => [metric.id, metric.label])))}
  <script>${businessEventExportScript}</script>
</body>
</html>`
}

function snapshotGapDescription(
  direction: MetricGoal['direction'],
  gap: number,
  hasCurrent: boolean,
  unit: string,
  decimals?: number
): string {
  if (!hasCurrent) return '暂无本期数据，无法计算与目标的差距。'
  const amount = `${formatSnapshotAmount(Math.abs(gap), decimals)} ${escapeXml(unit)}`
  if (direction === 'decrease') {
    if (gap > 0) return `超过上限 ${amount}`
    if (gap < 0) return `已低于上限 ${amount}`
    return '已达到降低目标。'
  }
  if (gap > 0) return `还差 ${amount}`
  if (gap < 0) return `已超出目标 ${amount}`
  return '已达到目标。'
}

function snapshotRulerPosition(value: number, otherValue: number): number {
  const lower = Math.min(value, otherValue)
  const upper = Math.max(value, otherValue)
  const padding = Math.max((upper - lower) * 0.15, Math.abs(upper) * 0.05, 1)
  return 8 + ((value - (lower - padding)) / (upper - lower + padding * 2)) * 84
}

function formatSnapshotAmount(value: number, decimals = 2): string {
  return value.toLocaleString('zh-CN', { maximumFractionDigits: decimals })
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  if (typeof window === 'undefined' || typeof URL.createObjectURL !== 'function') return
  downloadBlob(filename, new Blob([content], { type: mimeType }))
}

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  window.dispatchEvent(new CustomEvent('metricdeck-download', { detail: { filename, mimeType: blob.type, size: blob.size } }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** Capture the current grid in stage coordinates, independent of the viewport scale. */
export function captureStageSvg(stage: HTMLElement, includeBusinessEvents = false): string {
  const style = getComputedStyle(stage)
  const bounds = stage.getBoundingClientRect()
  const width = parseFloat(style.width) || stage.offsetWidth
  const height = parseFloat(style.height) || stage.offsetHeight
  const sx = width / bounds.width, sy = height / bounds.height
  const xml = new XMLSerializer()
  const fragments: string[] = []
  const visualStyles = ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray',
    'stroke-linecap', 'stroke-linejoin', 'opacity', 'font-family', 'font-size', 'font-weight', 'color',
    'stop-color', 'stop-opacity', 'text-anchor', 'dominant-baseline', 'visibility', 'display']
  const point = (rect: DOMRect) => ({ x: (rect.left - bounds.left) * sx, y: (rect.top - bounds.top) * sy,
    w: rect.width * sx, h: rect.height * sy })
  function scan(node: Element) {
    if (node.matches('[data-snapshot-exclude], script, style, input, select, textarea')) return
    const css = getComputedStyle(node)
    const isBusinessEventOverlay = node.classList.contains('business-event-overlay')
    const includeHiddenBusinessEventOverlay = includeBusinessEvents && isBusinessEventOverlay
    if ((css.display === 'none' && !includeHiddenBusinessEventOverlay) || css.visibility === 'hidden') return
    const {x,y,w,h} = point(node.getBoundingClientRect())
    if (node instanceof SVGSVGElement) {
      const copy = node.cloneNode(true) as SVGSVGElement
      const originals = [node, ...node.querySelectorAll('*')]
      ;[copy, ...copy.querySelectorAll('*')].forEach((target,i) => {
        const resolved = getComputedStyle(originals[i]!)
        for (const key of visualStyles) {
          if (includeBusinessEvents && target.classList.contains('business-event-overlay') && key === 'display') continue
          const val = resolved.getPropertyValue(key).replace(/url\(["']?[^#"')]*#([^"')]+)["']?\)/g,'url(#$1)')
          if (val) (target as SVGElement).style.setProperty(key,val)
        }
        target.removeAttribute('tabindex')
        if (includeBusinessEvents && target.classList.contains('business-event-overlay')) {
          target.classList.remove('business-events-hidden')
          ;(target as SVGElement).style.setProperty('display', 'inline')
        }
        if(target.localName === 'animateMotion') target.remove()
      })
      copy.style.setProperty('width', 'auto')
      copy.style.setProperty('height', 'auto')
      for (const [key,value] of Object.entries({x,y,width:w,height:h})) copy.setAttribute(key,String(value))
      fragments.push(xml.serializeToString(copy))
      return
    }
    const fill = css.backgroundColor
    if (fill && fill !== 'transparent' && fill !== 'rgba(0, 0, 0, 0)' && w && h) {
      fragments.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${parseFloat(css.borderRadius)||0}" fill="${escapeXml(fill)}"/>`)
    }
    for (const child of node.childNodes) {
      if (child.nodeType === 1) scan(child as Element)
      else if (child.nodeType === 3 && child.textContent?.trim()) {
        const range = document.createRange()
        range.selectNode(child)
        const textBounds = range.getBoundingClientRect?.() ?? node.getBoundingClientRect()
        const p = point(textBounds)
        fragments.push(`<text x="${p.x}" y="${p.y+p.h/2}" dominant-baseline="central" fill="${escapeXml(css.color)}" font-family="${escapeXml(css.fontFamily)}" font-size="${escapeXml(css.fontSize)}" font-weight="${escapeXml(css.fontWeight)}" xml:space="preserve">${escapeXml(child.textContent.trim().replace(/\s+/g,' '))}</text>`)
      }
    }
  }
  scan(stage)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${escapeXml(style.getPropertyValue('--bg-stage').trim())}"/>${fragments.join('')}</svg>`
}

export async function exportStagePng(svg: string, filename: string): Promise<void> {
  const image = new Image()
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  try {
    image.src = url
    if(typeof image.decode === 'function') await image.decode()
    else await new Promise<void>((resolve,reject) => { image.onload=()=>resolve(); image.onerror=()=>reject(Error('无法解码 SVG 图像。')) })
    const canvas = document.createElement('canvas')
    const dimensions = new DOMParser().parseFromString(svg,'image/svg+xml').documentElement
    canvas.width = Number(dimensions.getAttribute('width') || image.naturalWidth) * 2
    canvas.height = Number(dimensions.getAttribute('height') || image.naturalHeight) * 2
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('当前无法生成 PNG 图像。')
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const png = await new Promise<Blob>((resolve,reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('PNG 编码失败。'))))
    downloadBlob(filename,png)
  } finally { setTimeout(() => URL.revokeObjectURL(url), 10000) }
}
