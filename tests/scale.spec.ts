import { describe, expect, it } from 'vitest'
import { computeStageTransform } from '../src/utils/scale'

describe('AutoScaleStage transform math', () => {
  it('computes 1:1 unshifted transform on native 1920x1080 viewport in fit mode', () => {
    const res = computeStageTransform(1920, 1080, 'fit')
    expect(res.scaleX).toBe(1)
    expect(res.scaleY).toBe(1)
    expect(res.offsetX).toBe(0)
    expect(res.offsetY).toBe(0)
  })

  it('computes centered pillarbox offsets on ultrawide 2560x1080 viewport in fit mode', () => {
    const res = computeStageTransform(2560, 1080, 'fit')
    expect(res.scaleX).toBe(1)
    expect(res.scaleY).toBe(1)
    expect(res.offsetX).toBe(320)
    expect(res.offsetY).toBe(0)
  })

  it('computes uniform downscale and letterbox offset on 1280x1024 viewport in fit mode', () => {
    const res = computeStageTransform(1280, 1024, 'fit')
    expect(res.scaleX).toBeCloseTo(1280 / 1920, 4)
    expect(res.scaleY).toBeCloseTo(1280 / 1920, 4)
    expect(res.offsetX).toBe(0)
    expect(res.offsetY).toBeGreaterThan(0)
  })

  it('stretches scaleX and scaleY independently in fill mode', () => {
    const res = computeStageTransform(1440, 900, 'fill')
    expect(res.scaleX).toBeCloseTo(1440 / 1920, 4)
    expect(res.scaleY).toBeCloseTo(900 / 1080, 4)
    expect(res.offsetX).toBe(0)
    expect(res.offsetY).toBe(0)
  })

  it('locks width ratio with zero offsets in scroll mode', () => {
    const res = computeStageTransform(960, 600, 'scroll')
    expect(res.scaleX).toBe(0.5)
    expect(res.scaleY).toBe(0.5)
    expect(res.offsetX).toBe(0)
    expect(res.offsetY).toBe(0)
  })

  it('guards against zero or NaN viewport dimensions', () => {
    const res = computeStageTransform(0, Number.NaN, 'fit')
    expect(res.scaleX).toBeGreaterThan(0)
    expect(Number.isFinite(res.offsetY)).toBe(true)
  })
})
