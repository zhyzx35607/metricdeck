import { expect, it } from 'vitest'
import { cloneScenarioDataset } from '../src/data/presets'
import { repairDashboard } from '../src/utils/schemaAutoFix'

it('修复导入数据时保留目标线名称，也兼容旧的无名称配置', () => {
  const dataset = cloneScenarioDataset('smart-campus')
  dataset.trend.goalLine = { value: 0, series: 'primary', direction: 'lower', name: ' 零缺陷 ' }
  expect(repairDashboard(dataset).data.trend.goalLine).toEqual({
    value: 0, series: 'primary', direction: 'lower', name: '零缺陷'
  })
  delete dataset.trend.goalLine.name
  expect(repairDashboard(dataset).data.trend.goalLine).toEqual({
    value: 0, series: 'primary', direction: 'lower'
  })
})
