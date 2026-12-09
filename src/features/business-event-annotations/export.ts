import { businessEventMarkers } from '../chart-annotations/geometry'
import type { BusinessEventState } from './events'

export const businessEventExportStyles = `
.business-event-markers .business-event-range{fill-opacity:.16;stroke:none}
.business-event-markers .business-event-day{stroke-width:2;stroke-dasharray:5 4}
.business-event-markers a{cursor:pointer}
.business-event-markers a:focus{outline:none}
.business-event-markers a:focus .business-event-range,.business-event-markers a:focus .business-event-day{stroke:#fff;stroke-width:3}
.business-event-overlay{pointer-events:none}
.business-event-overlay .business-event-target{pointer-events:all;cursor:pointer}
.business-event-overlay .business-event-line{pointer-events:stroke;cursor:pointer}
.business-events-hidden .business-event-markers,.business-events-hidden .business-event-overlay{display:none}
.business-event-section{margin-top:22px;padding:18px;border:1px solid #263b54;border-radius:14px;background:rgba(15,28,47,.94)}
.business-event-section h2{margin:0;font-size:18px}
.business-event-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
.business-event-toggle,.business-event-jump{border:1px solid #3a506b;border-radius:7px;padding:7px 10px;background:#17283f;color:#e2e8f0;font:inherit;font-size:12px;cursor:pointer}
.business-event-toggle:hover,.business-event-jump:hover{background:#203852}
.business-event-list{display:grid;gap:8px}
.business-event-item{border:1px solid #263b54;border-radius:9px;padding:10px 12px;background:rgba(8,16,32,.5)}
.business-event-item summary{display:flex;align-items:center;gap:9px;cursor:pointer;font-size:13px;font-weight:650;list-style:none}
.business-event-item summary::-webkit-details-marker{display:none}
.business-event-color{width:10px;height:10px;border-radius:50%;flex:0 0 auto}
.business-event-date{margin:7px 0;color:#91a4bd;font-size:11px}
.business-event-description{margin:0;color:#cbd5e1;font-size:12px;line-height:1.6;white-space:pre-wrap}
.business-event-actions{display:flex;align-items:center;gap:10px;margin-top:9px}
.business-event-metrics{color:#91a4bd;font-size:10px}
.business-event-empty{margin:0;color:#91a4bd;font-size:12px}
@media(max-width:600px){.business-event-heading{align-items:flex-start;flex-direction:column}}
`

export function renderBusinessEventMarkers(
  state: BusinessEventState | undefined,
  points: Array<{ date: string; x: number }>,
  bounds: { left: number; right: number },
  vertical: { top: number; bottom: number },
  metricIds: string[],
  chartIndex: number
): string {
  if (!state || !state.events.length || !points.length) return ''
  const markers = businessEventMarkers(state.events, points, bounds, metricIds)
  if (!markers.length) return ''
  const contents = markers.map(marker => {
    const eventIndex = state.events.findIndex(event => event.id === marker.event.id)
    const color = safeColor(marker.event.color)
    const title = `${marker.event.title} · ${marker.event.startDate}${marker.event.endDate === marker.event.startDate ? '' : ` 至 ${marker.event.endDate}`}${marker.event.description ? ` · ${marker.event.description}` : ''}`
    const href = `#business-event-detail-${eventIndex}`
    if (marker.range) {
      const width = Math.max(1, marker.endX - marker.startX)
      return `<a class="business-event-marker" href="${href}" data-business-event-id="${escapeHtml(marker.event.id)}" data-start-date="${marker.event.startDate}" data-end-date="${marker.event.endDate}" aria-label="${escapeHtml(title)}"><title>${escapeHtml(title)}</title><rect class="business-event-range" x="${marker.startX}" y="${vertical.top}" width="${width}" height="${vertical.bottom - vertical.top}" fill="${color}"/><line x1="${marker.startX}" y1="${vertical.top}" x2="${marker.startX}" y2="${vertical.bottom}" stroke="${color}" stroke-width="1"/><line x1="${marker.endX}" y1="${vertical.top}" x2="${marker.endX}" y2="${vertical.bottom}" stroke="${color}" stroke-width="1"/></a>`
    }
    const hitLeft = Math.max(bounds.left, marker.anchorX - 7)
    const hitRight = Math.min(bounds.right, marker.anchorX + 7)
    return `<a class="business-event-marker" href="${href}" data-business-event-id="${escapeHtml(marker.event.id)}" data-start-date="${marker.event.startDate}" data-end-date="${marker.event.endDate}" aria-label="${escapeHtml(title)}"><title>${escapeHtml(title)}</title><rect x="${hitLeft}" y="${vertical.top}" width="${hitRight - hitLeft}" height="${vertical.bottom - vertical.top}" fill="transparent"/><line class="business-event-day" x1="${marker.anchorX}" y1="${vertical.top}" x2="${marker.anchorX}" y2="${vertical.bottom}" stroke="${color}"/></a>`
  }).join('')
  return `<g class="business-event-markers" data-business-event-chart="${chartIndex}">${contents}</g>`
}

export function renderBusinessEventSection(
  state: BusinessEventState | undefined,
  metricLabels: Record<string, string> = {}
): string {
  const events = state?.events ?? []
  if (!events.length) return ''
  const items = events.map((event, index) => {
    const date = event.startDate === event.endDate ? event.startDate : `${event.startDate} 至 ${event.endDate}`
    const metricNames = event.metricIds.map(id => metricLabels[id] ?? id)
    const metricSummary = metricNames.length ? metricNames.join('、') : '全部指标'
    return `<details class="business-event-item" id="business-event-detail-${index}" data-business-event-detail-id="${escapeHtml(event.id)}"><summary><i class="business-event-color" style="background:${safeColor(event.color)}"></i>${escapeHtml(event.title)}</summary><p class="business-event-date">${date}</p><p class="business-event-description">${escapeHtml(event.description || '暂无说明。')}</p><div class="business-event-actions"><button class="business-event-jump" type="button" data-business-event-jump="${escapeHtml(event.id)}">定位到图中日期</button><span class="business-event-metrics">关联指标：${escapeHtml(metricSummary)}</span></div></details>`
  }).join('')
  const hidden = state?.hidden === true
  return `<section class="business-event-section"><div class="business-event-heading"><h2>业务事件</h2><button class="business-event-toggle" type="button" data-business-events-toggle aria-pressed="${!hidden}">${hidden ? '显示图中事件' : '隐藏图中事件'}</button></div><div class="business-event-list">${items}</div></section>`
}

export const businessEventExportScript = `
(()=>{
  const toggle=document.querySelector('[data-business-events-toggle]');
  const setHidden=hidden=>{
    document.body.classList.toggle('business-events-hidden',hidden);
    if(toggle){toggle.textContent=hidden?'显示图中事件':'隐藏图中事件';toggle.setAttribute('aria-pressed',String(!hidden));}
  };
  toggle?.addEventListener('click',()=>setHidden(!document.body.classList.contains('business-events-hidden')));
  document.querySelectorAll('[data-business-event-jump]').forEach(button=>button.addEventListener('click',()=>{
    const id=button.getAttribute('data-business-event-jump');
    const marker=[...document.querySelectorAll('.business-event-marker')].find(item=>item.getAttribute('data-business-event-id')===id);
    setHidden(false);
    marker?.scrollIntoView({behavior:'smooth',block:'center',inline:'center'});
    marker?.focus();
  }));
  const showDetail=detail=>{
    if(detail instanceof HTMLDetailsElement){detail.open=true;detail.scrollIntoView({behavior:'smooth',block:'center'});}
  };
  document.querySelectorAll('.business-event-marker').forEach(marker=>{
    marker.setAttribute('tabindex','0');
    const open=()=>showDetail([...document.querySelectorAll('[data-business-event-detail-id]')].find(detail=>detail.getAttribute('data-business-event-detail-id')===marker.getAttribute('data-business-event-id')));
    marker.addEventListener('click',event=>{event.preventDefault();open();});
    marker.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open();}});
  });
  const openDetail=()=>showDetail(document.getElementById(location.hash.slice(1)));
  addEventListener('hashchange',openDetail);
  openDetail();
})();
`

export function businessEventBodyClass(state: BusinessEventState | undefined): string {
  return state?.hidden ? 'business-events-hidden' : ''
}

function safeColor(value: string): string {
  return /^#[\da-f]{6}$/i.test(value) ? value : '#60a5fa'
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!)
}
