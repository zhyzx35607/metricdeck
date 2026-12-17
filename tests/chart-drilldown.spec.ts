import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import SparkTrendChart from '../src/components/charts/SparkTrendChart.vue'
import { cloneScenarioDataset } from '../src/data/presets'

describe('趋势图数据点钻取', () => {
  it('点击、按 Enter 或 Space 打开数据点并原样 emit 趋势数据', async () => {
    const config = cloneScenarioDataset('smart-campus').trend
    const wrapper = mount(SparkTrendChart, { props: { config } })
    const clickedPointIndex = 2
    const keyboardPointIndex = 4
    const spacePointIndex = 6

    await wrapper.get(`[data-testid="trend-drilldown-point-${clickedPointIndex}"]`).trigger('click')
    await wrapper.get(`[data-testid="trend-drilldown-point-${keyboardPointIndex}"]`).trigger('keydown', { key: 'Enter' })
    await wrapper.get(`[data-testid="trend-drilldown-point-${spacePointIndex}"]`).trigger('keydown', { key: ' ' })

    const emittedPoints = wrapper.emitted('drilldown')?.map(([point]) => point)
    expect(emittedPoints).toEqual([config.points[clickedPointIndex], config.points[keyboardPointIndex], config.points[spacePointIndex]])
    expect(emittedPoints?.[0]).toBe(config.points[clickedPointIndex])
    expect(emittedPoints?.[1]).toBe(config.points[keyboardPointIndex])
    expect(emittedPoints?.[2]).toBe(config.points[spacePointIndex])
    wrapper.unmount()
  })
})
