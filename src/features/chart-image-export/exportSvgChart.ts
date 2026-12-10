export interface ChartImageMetadata {
  title: string
  timeRange: string
  filters: string | readonly string[]
}

const IMAGE_WIDTH = 1200
const CHART_WIDTH = 1120

/** Build a safe, readable PNG filename from a chart title and its displayed date range. */
export function chartImageFilename(title: string, timeRange: string): string {
  const cleanPart = (value: string, fallback: string) => value
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '-')
    .replace(/\s+/g, '_')
    .replace(/-+/g, '-')
    .replace(/^[. _-]+|[. _-]+$/g, '')
    .slice(0, 64) || fallback

  return `${cleanPart(title, '趋势图')}_${cleanPart(timeRange, '当前范围')}.png`
}

/**
 * Compose a self-contained chart SVG using the chart card background and
 * visible context. This is deterministic so browser smoke tests can inspect
 * the exact text before rasterizing it.
 */
export function composeChartImageSvg(sourceSvg: string, metadata: ChartImageMetadata): string {
  const match = sourceSvg.trim().match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/i)
  if (!match) throw new Error('图表 SVG 无法解析')

  const rootAttributes = match[1] ?? ''
  const chartMarkup = match[2] ?? ''
  const backgroundMatch = rootAttributes.match(/\bdata-export-background\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
  const background = backgroundMatch?.[1] ?? backgroundMatch?.[2] ?? 'rgb(255, 255, 255)'
  const titleColor = betterContrast(background, '#172033', '#f8fafc')
  const detailText = betterContrast(background, '#475569', '#cbd5e1')
  const viewBoxMatch = rootAttributes.match(/\bviewBox\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
  const viewBox = viewBoxMatch?.[1] ?? viewBoxMatch?.[2]
  if (!viewBox) throw new Error('图表缺少 viewBox')
  const [, , viewBoxWidth, viewBoxHeight] = parseViewBox(viewBox)
  const rootStyle = rootAttributes.match(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
  const styleAttribute = rootStyle ? ` style="${escapeAttribute(rootStyle[1] ?? rootStyle[2] ?? '')}"` : ''

  const titleLines = wrap(metadata.title.trim() || '趋势图', 28)
  const rangeLines = wrap(`时间范围：${metadata.timeRange.trim() || '未指定'}`, 64)
  const filterValue = Array.isArray(metadata.filters) ? metadata.filters.filter(Boolean).join('；') : metadata.filters
  const filterLines = wrap(`筛选条件：${filterValue.trim() || '无额外筛选'}`, 68)
  const headingTop = 48
  const titleLineHeight = 42
  const detailLineHeight = 24
  const titleEnd = headingTop + titleLines.length * titleLineHeight
  const rangeStart = titleEnd + 4
  const filterStart = rangeStart + rangeLines.length * detailLineHeight + 4
  const chartTop = filterStart + filterLines.length * detailLineHeight + 20
  const chartHeight = Math.ceil(CHART_WIDTH * viewBoxHeight / viewBoxWidth)
  const imageHeight = chartTop + chartHeight + 40

  const titleText = titleLines.map((line, index) =>
    `<text x="40" y="${headingTop + index * titleLineHeight}" fill="${titleColor}" font-family="Arial, sans-serif" font-size="32" font-weight="700">${escapeText(line)}</text>`
  ).join('')
  const rangeText = rangeLines.map((line, index) =>
    `<text x="40" y="${rangeStart + 19 + index * detailLineHeight}" fill="${detailText}" font-family="Arial, sans-serif" font-size="16">${escapeText(line)}</text>`
  ).join('')
  const filterText = filterLines.map((line, index) =>
    `<text x="40" y="${filterStart + 19 + index * detailLineHeight}" fill="${detailText}" font-family="Arial, sans-serif" font-size="16">${escapeText(line)}</text>`
  ).join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_WIDTH}" height="${imageHeight}" viewBox="0 0 ${IMAGE_WIDTH} ${imageHeight}"><rect width="100%" height="100%" fill="${escapeAttribute(background)}"/>${titleText}${rangeText}${filterText}<svg x="40" y="${chartTop}" width="${CHART_WIDTH}" height="${chartHeight}" viewBox="${escapeAttribute(viewBox)}" preserveAspectRatio="xMidYMid meet"${styleAttribute}>${chartMarkup}</svg></svg>`
}

/** Copy computed SVG styles so the downloaded image does not depend on page CSS. */
export function serializeChartSvg(chart: SVGSVGElement): string {
  const clone = chart.cloneNode(true) as SVGSVGElement
  const originalNodes = [chart, ...Array.from(chart.querySelectorAll('*'))]
  const clonedNodes = [clone, ...Array.from(clone.querySelectorAll('*'))]
  const styleProperties = [
    'color', 'display', 'visibility', 'opacity', 'fill', 'fill-opacity', 'fill-rule',
    'stroke', 'stroke-opacity', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
    'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'font-family',
    'font-size', 'font-weight', 'font-style', 'text-anchor', 'dominant-baseline',
    'alignment-baseline', 'shape-rendering', 'clip-path', 'clip-rule', 'transform',
    'stop-color', 'stop-opacity', 'flood-color', 'flood-opacity', 'color-interpolation'
  ]

  originalNodes.forEach((node, index) => {
    const clonedNode = clonedNodes[index]
    if (!clonedNode) return
    const computed = window.getComputedStyle(node)
    const styles = styleProperties
      .map(property => [property, computed.getPropertyValue(property)] as const)
      .filter(([, value]) => value.trim())
      .map(([property, value]) => `${property}:${value.trim()}`)
    if (styles.length) clonedNode.setAttribute('style', styles.join(';'))
  })

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('data-export-background', chartCardBackground(chart))
  return new XMLSerializer().serializeToString(clone)
}

function chartCardBackground(chart: SVGSVGElement): string {
  let element: Element | null = chart.closest('.canvas-card') ?? chart.parentElement
  while (element) {
    const background = window.getComputedStyle(element).backgroundColor
    const rgba = background.match(/^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/i)
    // Card backgrounds can be translucent; use their base color as an opaque
    // backdrop so the exported chart keeps the page's light or dark contrast.
    if (rgba && Number(rgba[4] ?? 1) > 0) return `rgb(${rgba[1]}, ${rgba[2]}, ${rgba[3]})`
    element = element.parentElement
  }
  return 'rgb(255, 255, 255)'
}

function betterContrast(background: string, dark: string, light: string): string {
  const luminance = (channels: number[]): number => {
    const [red, green, blue] = channels.map(channel => {
      const normalized = channel / 255
      return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!
  }
  const rgb = background.match(/^rgb\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)\s*\)$/i)
  const backgroundLuminance = luminance(rgb ? rgb.slice(1).map(Number) : [255, 255, 255])
  const contrast = (color: string): number => {
    const colorLuminance = luminance([1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16)))
    return (Math.max(backgroundLuminance, colorLuminance) + 0.05) / (Math.min(backgroundLuminance, colorLuminance) + 0.05)
  }
  const darkContrast = contrast(dark)
  const lightContrast = contrast(light)
  return darkContrast >= lightContrast ? dark : light
}

/** Download the supplied, currently displayed SVG as a PNG with its context. */
export async function downloadChartImage(chart: SVGSVGElement, metadata: ChartImageMetadata): Promise<void> {
  const svg = composeChartImageSvg(serializeChartSvg(chart), metadata)
  const heightMatch = svg.match(/\bheight="(\d+)"/)
  const height = Number(heightMatch?.[1])
  if (!height) throw new Error('图表图片尺寸无效')

  const svgUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }))
  try {
    const image = await loadImage(svgUrl)
    const canvas = document.createElement('canvas')
    canvas.width = IMAGE_WIDTH
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器无法生成图表图片')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, IMAGE_WIDTH, height)
    const png = await canvasToBlob(canvas)
    const pngUrl = URL.createObjectURL(png)
    const anchor = document.createElement('a')
    anchor.href = pngUrl
    anchor.download = chartImageFilename(metadata.title, metadata.timeRange)
    anchor.style.display = 'none'
    document.body.append(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(pngUrl), 0)
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('图表图片生成失败'))
    image.src = url
  })
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('图表图片生成失败')), 'image/png')
  })
}

function wrap(value: string, maximum: number): string[] {
  const characters = Array.from(value)
  if (!characters.length) return ['']
  const lines: string[] = []
  for (let index = 0; index < characters.length; index += maximum) {
    lines.push(characters.slice(index, index + maximum).join(''))
  }
  return lines
}

function parseViewBox(value: string): [number, number, number, number] {
  const values = value.trim().split(/[\s,]+/).map(Number)
  if (values.length !== 4 || values.some(number => !Number.isFinite(number)) || values[2]! <= 0 || values[3]! <= 0) {
    throw new Error('图表 viewBox 无效')
  }
  return values as [number, number, number, number]
}

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttribute(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;').replace(/'/g, '&apos;')
}
