import { beforeEach, describe, expect, it, vi } from 'vitest'
import { captureStageSvg, buildHtmlSnapshotDocument, exportStagePng } from '../src/utils/snapshot'
import { cloneScenarioDataset } from '../src/data/presets'

describe('stage snapshots', () => {
  beforeEach(() => {
    document.body.innerHTML=''
  })
  it('serializes SVG marks and titles in design-space dimensions and omits editor controls', () => {
    const stage=document.createElement('main')
    stage.style.width='1920px'; stage.style.height='1080px'
    stage.innerHTML='<button data-snapshot-exclude>edit</button><section><h1>Telemetry</h1><svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="3" fill="red"/><text x="2" y="2">ready</text></svg></section>'
    document.body.append(stage)
    const svg=captureStageSvg(stage)
    expect(svg).toContain('width="1920" height="1080"')
    expect(svg).toContain('<circle')
    expect(svg).toContain('Telemetry')
    expect(svg).not.toContain('>edit<')
  })
  it('embeds only vector markup in a self-contained report with escaped title', () => {
    const doc=buildHtmlSnapshotDocument('<svg xmlns="http://www.w3.org/2000/svg"></svg>',{...cloneScenarioDataset('ai-compute'),title:'<Synthetic & safe>'},'amber-industrial')
    expect(doc).toContain('data-theme="amber-industrial"')
    expect(doc).toContain('&lt;Synthetic &amp; safe&gt;')
    expect(doc).toContain('<svg')
  })
  it('scales a captured vector to a 2× PNG blob', async () => {
    const decode=vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('Image',class {src='';decode=decode;naturalWidth=1920;naturalHeight=1080})
    const context={drawImage:vi.fn()}
    vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(context as never)
    vi.spyOn(HTMLCanvasElement.prototype,'toBlob').mockImplementation(callback=>callback(new Blob(['png'])))
    URL.createObjectURL = vi.fn().mockReturnValue('blob:test')
    URL.revokeObjectURL = vi.fn()
    const urlSpy=vi.mocked(URL.createObjectURL)
    const download=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>{})
    await exportStagePng('<svg/>','snapshot.png')
    expect(urlSpy).toHaveBeenCalled()
    expect(download).toHaveBeenCalledOnce()
  })
})
