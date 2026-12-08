import { describe, expect, it, vi, afterEach } from 'vitest'
import { cloneScenarioDataset, SCENARIO_PRESETS } from '../src/data/presets'
import { generateOffline, generateWithGateway } from '../src/services/studioGeneration'
import { defaultLayout, LayoutHistory, parseLayout } from '../src/utils/layout'
import { diagnoseAndRepair, validateDashboardJson } from '../src/utils/validator'
import type { ScenarioId } from '../src/types/dashboard'

afterEach(() => vi.unstubAllGlobals())
describe('layout history', () => {
  it.each(Object.keys(SCENARIO_PRESETS))('has a valid 12-column layout for %s', (id) => {
    expect(parseLayout(JSON.stringify(defaultLayout(id)))).toEqual(defaultLayout(id))
  })
  it('can undo and redo fifty changes', () => {
    const initial = defaultLayout('ai-compute')
    const history = new LayoutHistory(initial)
    for(let i=0;i<50;i++) history.commit(initial.map((c,j)=>j?c:{...c,id:`revision-${i}`}))
    for(let i=0;i<50;i++) { expect(history.canUndo).toBe(true); history.undo() }
    expect(history.current).toEqual(initial)
    for(let i=0;i<50;i++) { expect(history.canRedo).toBe(true); history.redo() }
    expect(history.current[0]!.id).toBe('revision-49')
  })
  it('discards future states when branching', () => {
    const history = new LayoutHistory(defaultLayout('finance'))
    history.commit([]); history.undo(); history.commit(history.current.slice(1))
    expect(history.canRedo).toBe(false)
  })
  it('protects current state from aliased inputs and outputs', () => {
    const initial = defaultLayout('finance')
    const history = new LayoutHistory(initial)
    initial[0]!.x = 8; history.current[0]!.x = 9
    expect(history.current[0]!.x).toBe(0)
  })
  it.each([{x:12},{y:6},{w:0},{h:9},{kind:'unknown'},{x:1.5},{id:''}])('rejects invalid card patch %j without losing history', patch => {
    const initial = defaultLayout('finance')
    const history = new LayoutHistory(initial)
    expect(() => history.commit([{...initial[0],...patch},...initial.slice(1)] as typeof initial)).toThrow()
    expect(history.current).toEqual(initial)
  })
  it('rejects overlapping cards and duplicate IDs', () => {
    const [a,b] = defaultLayout('finance')
    expect(() => parseLayout([a,{...b,x:a!.x}])).toThrow(/不能重叠/)
    expect(() => parseLayout([a,{...b,id:a!.id}])).toThrow(/卡片 ID 必须唯一/)
  })
})

describe('schema and generation', () => {
  it.each(Object.keys(SCENARIO_PRESETS) as ScenarioId[])('accepts and preserves the %s preset', id => {
    const data = cloneScenarioDataset(id)
    expect(diagnoseAndRepair(data,id).changes).toEqual([])
    expect(validateDashboardJson(data).data).toEqual(data)
  })
  it('repairs missing fields, colors, weights and score alignment with path diffs', () => {
    const data = cloneScenarioDataset('ai-compute')
    data.roseSectors[0]!.color = 'url(unsafe)'
    data.advanced!.flows[0]!.weight = -7
    data.advanced!.series[0]!.values = [-1,200]
    delete (data as Partial<typeof data>).title
    const result = diagnoseAndRepair(data,'ai-compute')
    expect(result.diagnostics.valid).toBe(false)
    expect(result.changes.join('\n')).toMatch(/roseSectors\[0\].color/)
    expect(result.data.advanced!.flows[0]!.weight).toBe(0)
    expect(result.data.advanced!.series[0]!.values).toEqual([0,100,0,0,0,0])
    expect(validateDashboardJson(result.data).valid).toBe(true)
    expect(diagnoseAndRepair(result.data,'ai-compute').changes).toEqual([])
  })
  it('reports malformed syntax and rebuilds a usable document', () => {
    const result = diagnoseAndRepair('{')
    expect(result.diagnostics.errors[0]).toContain('Parse Error')
    expect(result.changes.join(' ')).toContain('syntax')
    expect(validateDashboardJson(result.data).valid).toBe(true)
  })
  it('deduplicates IDs and removes invalid topology links', () => {
    const data = cloneScenarioDataset('finance')
    data.kpis[1]!.id = data.kpis[0]!.id
    data.advanced!.edges.push({from:'unknown',to:'missing',weight:1})
    const repaired = diagnoseAndRepair(data,'finance').data
    expect(new Set(repaired.kpis.map(k=>k.id)).size).toBe(repaired.kpis.length)
    expect(repaired.advanced!.edges).toHaveLength(data.advanced!.edges.length-1)
  })
  it.each([
    ['园区零碳能源','smart-campus'],['GPU inference gateway','ai-compute'],
    ['供应链全球履约','supply-chain'],['交易金融风控','finance'],['Multi-agent benchmark','agent-eval']
  ])('uses semantic signals in %s to build a complete dashboard', (prompt,id) => {
    const {data,scenario} = generateOffline(prompt)
    expect({scenario,title:data.title}).toEqual({scenario:id,title:prompt})
    expect(validateDashboardJson(data).valid).toBe(true)
  })
  it('repairs fenced JSON from a gateway response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok:true,json:async()=>({choices:[{message:{content:'```json\n{"title":"Synthetic dashboard"}\n```'}}]})
    }))
    const result = await generateWithGateway('交易','https://example.test/chat','demo','')
    expect(result.data.title).toBe('Synthetic dashboard')
    expect(result.changes.length).toBeGreaterThan(0)
    expect(validateDashboardJson(result.data).valid).toBe(true)
  })
  it('rejects non-HTTPS gateway endpoints before a request', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch',fetch)
    await expect(generateWithGateway('demo','http://example.test/chat','demo','')).rejects.toThrow(/HTTPS/)
    expect(fetch).not.toHaveBeenCalled()
  })
})
