import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import Sankey from '../src/components/charts/SankeyFlowChart.vue'
import Radar from '../src/components/charts/RadarBenchmarkChart.vue'
import Flame from '../src/components/charts/FlameTimelineChart.vue'
import Topology from '../src/components/charts/TopologyGraphChart.vue'
import Box from '../src/components/charts/BoxDistributionChart.vue'
import Gauge from '../src/components/charts/GaugeClusterCard.vue'
import Layout from '../src/components/studio/LayoutEditor.vue'
import { demoCharts } from '../src/data/presets'
const a = demoCharts('ai-compute')

describe('native chart interactions', () => {
  it('pins a routing link and dims unrelated Sankey links', async () => {
    const w = mount(Sankey,{props:{links:a.flows}})
    const first = w.get('path.mark')
    await first.trigger('mouseenter')
    expect(w.get('output').text()).toContain('Token gateway → KV cache')
    await first.trigger('click')
    await first.trigger('mouseleave')
    expect(w.findAll('path.dimmed').length).toBeGreaterThan(0)
    w.unmount()
  })
  it('limits overlays to five and announces a dimension via keyboard', async () => {
    const demo = demoCharts('agent-eval')
    const w = mount(Radar,{props:{dimensions:demo.dimensions,series:[...demo.series,...demo.series]}})
    expect(w.findAll('circle.mark')).toHaveLength(30)
    await w.get('circle.mark').trigger('focus')
    expect(w.get('output').text()).toContain('Atlas · Accuracy')
    await w.get('circle.mark').trigger('keydown.enter')
    await w.get('circle.mark').trigger('blur')
    expect(w.get('output').text()).toContain('Atlas · Accuracy')
    w.unmount()
  })
  it('marks slow spans and changes the time window on zoom and pan', async () => {
    const w = mount(Flame,{props:{spans:a.spans}})
    const span = w.get('[aria-label*="SLOW"]')
    await span.trigger('mouseenter')
    await span.trigger('click')
    await span.trigger('mouseleave')
    expect(w.get('output').text()).toContain('ms · SLOW')
    await w.get('select').setValue('2')
    await w.get('input').setValue('50')
    expect(w.get('svg').findAll('g.mark').length).toBeGreaterThan(0)
    w.unmount()
  })
  it('has animated particles and traces downstream from a degraded node', async () => {
    const w = mount(Topology,{props:{nodes:a.nodes,edges:a.edges}})
    expect(w.findAll('animateMotion')).toHaveLength(a.edges.length)
    await w.get('[aria-label^="GPU pool"]').trigger('click')
    expect(w.get('output').text()).toMatch(/GPU pool.*77% health.*1 downstream/)
    expect(w.findAll('g.mark.dimmed')).toHaveLength(2)
    w.unmount()
  })
  it('renders violin shapes and exposes all tail percentiles on focus', async () => {
    const w = mount(Box,{props:{distributions:a.distributions}})
    expect(w.findAll('polygon')).toHaveLength(a.distributions.length)
    await w.get('g.mark').trigger('focus')
    expect(w.get('output').text()).toMatch(/P50.*P90.*P95.*P99/)
    w.unmount()
  })
  it('reports SLA compliance and visually flags breaches', async () => {
    const w = mount(Gauge,{props:{gauges:a.gauges}})
    expect(w.findAll('.breach')).toHaveLength(1)
    await w.get('[aria-label*="Below target"]').trigger('click')
    expect(w.get('output').text()).toContain('Below target')
    w.unmount()
  })
  it('replaces and removes cards and restores them through undo and redo', async () => {
    const w = mount(Layout,{props:{scenario:'ai-compute',editing:true}})
    await w.get('[aria-label="Replace chart"]').setValue('radar')
    expect(w.get('.dashboard-slot').attributes('data-card')).toBe('radar')
    await w.get('[aria-label="Remove card"]').trigger('click')
    expect(w.findAll('.dashboard-slot')).toHaveLength(5)
    const button = (label: string) => w.findAll('button').find(b=>b.text()===label)!
    await button('Undo').trigger('click')
    expect(w.get('.dashboard-slot').attributes('data-card')).toBe('radar')
    await button('Redo').trigger('click')
    expect(w.findAll('.dashboard-slot')).toHaveLength(5)
    w.unmount()
  })
})
