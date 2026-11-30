import { describe, expect, it } from 'vitest'
import { clipSpans, distributionStats, downstream, layeredNodes, quantile, radarPoints, sankeyRibbons } from '../src/utils/geometry'

const edge = (from: string, to: string, weight = 1) => ({from,to,weight})
const span = (start: number, duration: number) => ({name:'worker',start,duration,depth:2})

describe('native chart geometry', () => {
  it('layers a diamond in dependency order', () => {
    const map = layeredNodes(['a','b','c','d'], [edge('a','b'),edge('a','c'),edge('b','d'),edge('c','d')])
    expect(map.get('a')!.x).toBeLessThan(map.get('b')!.x)
    expect(map.get('d')!.x).toBeGreaterThan(map.get('c')!.x)
    expect(map.get('b')!.y).not.toBe(map.get('c')!.y)
  })
  it('keeps cyclic and isolated services visible', () => {
    const map = layeredNodes(['a','b','c'], [edge('a','b'),edge('b','a')])
    expect(map.size).toBe(3)
    expect(map.get('a')!.x).toBe(map.get('b')!.x)
  })
  it('ignores unknown endpoints in topology layout', () => {
    expect([...layeredNodes(['a'],[edge('a','unknown')]).keys()]).toEqual(['a'])
  })
  it('follows propagation through branches, stops at cycles and excludes upstream', () => {
    expect(downstream('a',[edge('up','a'),edge('a','b'),edge('a','c'),edge('c','a')])).toEqual(new Set(['a','b','c']))
  })
  it('draws closed cubic ribbons with conserved relative thickness', () => {
    const {ribbons, heights} = sankeyRibbons([edge('input','a',10),edge('input','b',30)])
    expect(ribbons[1]!.thickness / ribbons[0]!.thickness).toBeCloseTo(3)
    expect(heights.get('input')).toBeCloseTo(ribbons[0]!.thickness+ribbons[1]!.thickness)
    expect(ribbons[0]!.path).toMatch(/^M.+ C.+ L.+ C.+ Z$/)
  })
  it('stacks merged inflows without overlaps', () => {
    const {ribbons} = sankeyRibbons([edge('a','c',10),edge('b','c',20)])
    const ends = ribbons.map(r => Number(r.path.match(/ C[^C]*? ([\d.-]+),([\d.-]+) L/)?.[2]))
    expect(ends[1]! - ends[0]!).toBeCloseTo(ribbons[0]!.thickness)
  })
  it('collapses negative flow to zero', () => {
    expect(sankeyRibbons([edge('a','b',-2)]).ribbons[0]!.thickness).toBe(0)
  })
  it('handles empty flow data', () => {
    expect(sankeyRibbons([]).ribbons).toEqual([])
  })
  it.each([[0,0],[25,22],[50,44],[75,66],[100,88],[-5,0],[105,88]])('projects radar score %s to radius %s', (score,radius) => {
    expect(radarPoints([score])[0]!.y).toBeCloseTo(120-radius)
  })
  it('places dimensions at equal angular intervals', () => {
    const p = radarPoints([100,100,100,100])
    expect(p.map(({x,y}) => [Math.round(x),Math.round(y)])).toEqual([[300,32],[388,120],[300,208],[212,120]])
  })
  it.each([[0,15,0,50],[15,15,50,50],[12,4,20,40],[0,30,0,100]])('clips span %s + %s against both window edges', (start,duration,x,width) => {
    expect(clipSpans([span(start,duration)],10,20,100)[0]).toMatchObject({x,width,depth:2})
  })
  it('excludes spans touching the half-open window and zero duration', () => {
    expect(clipSpans([span(0,10),span(20,4),span(12,0)],10,20)).toEqual([])
  })
  it('rejects empty time windows', () => {
    expect(clipSpans([span(0,50)],20,20)).toEqual([])
  })
  it.each([[.5,15],[.9,27],[.95,28.5],[.99,29.7],[2,30],[-1,0]])('interpolates quantile %s', (p,wanted) => {
    expect(quantile([0,10,20,30],p)).toBeCloseTo(wanted)
  })
  it('filters invalid samples without mutating data', () => {
    const samples = [4,2,NaN,3,1]
    const result = distributionStats(samples)
    expect(result).toMatchObject({min:1,q1:1.75,p50:2.5,q3:3.25,max:4})
    expect(samples[0]).toBe(4)
  })
  it('keeps violin density finite for sparse samples', () => {
    expect(distributionStats([5,5]).density.every(p=>p.density===1)).toBe(true)
    expect(distributionStats([]).density.every(p=>p.density===0)).toBe(true)
  })
})
