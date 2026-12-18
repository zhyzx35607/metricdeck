import { describe, expect, it } from 'vitest'
import {
  buildChartDataCsv,
  buildChartDataTable,
  type ChartDataContext,
  type ChartDataPoint
} from '../src/features/dashboard-views/chart-data'

const context: ChartDataContext = {
  metricName: '销售额',
  aggregation: '求和'
}

describe('图表数据表格转换', () => {
  it('使用中文表头并逐行保留指标与筛选上下文', () => {
    const table = buildChartDataTable([{ date: '2026-12-18', label: '12月18日', value: 125.5 }], {
      metricName: '净销售额',
      dateColumn: '下单日期',
      aggregation: '平均值',
      dimensionColumn: '业务线',
      dimensionValue: '线上'
    })

    expect(table).toEqual({
      headers: ['下单日期', '数据点', '指标', '数值', '聚合方式', '筛选维度', '筛选值', '数据范围'],
      rows: [['2026-12-18', '12月18日', '净销售额', 125.5, '平均值', '业务线', '线上', '图表聚合数据（非原始明细）']]
    })
  })

  it.each(['求和', '平均值', '计数'])('原样保留调用方传入的聚合方式：%s', aggregation => {
    const table = buildChartDataTable([{ date: '', label: '数据点', value: 1 }], { ...context, aggregation })

    expect(table.rows[0]?.[4]).toBe(aggregation)
  })

  it('不四舍五入有限数值，并保留零与真实负数', () => {
    const values = [1234.567890123, -0.000000012345, 0, -1234.56789, Number.MIN_VALUE, Number.MAX_VALUE]
    const points = values.map(value => ({ date: '', label: '数据点', value }))

    expect(buildChartDataTable(points, context).rows.map(row => row[3])).toEqual(values)
  })

  it('将空值及所有非有限数值保留为 null 而非补零', () => {
    const points = [null, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
      .map(value => ({ date: '', label: '数据点', value }))

    expect(buildChartDataTable(points, context).rows.map(row => row[3])).toEqual([null, null, null, null])
  })

  it('不补造日期、不排序、不聚合重复日期，并且不修改传入点位', () => {
    const points: ChartDataPoint[] = [
      { date: '2026-12-18', label: '最新', value: 18 },
      { date: '', label: '没有日期', value: 7 },
      { date: '2026-12-16', label: '较早', value: 16 },
      { date: '2026-12-18', label: '重复日期', value: 8 }
    ]
    const original = structuredClone(points)

    const table = buildChartDataTable(points, context)

    expect(table.rows.map(row => row.slice(0, 4))).toEqual([
      ['2026-12-18', '最新', '销售额', 18],
      ['', '没有日期', '销售额', 7],
      ['2026-12-16', '较早', '销售额', 16],
      ['2026-12-18', '重复日期', '销售额', 8]
    ])
    expect(points).toEqual(original)
  })

  it.each([
    {},
    { dateColumn: '', dimensionColumn: '', dimensionValue: '' }
  ])('日期字段缺省为日期，空筛选维度和值标为全部：%j', optionalContext => {
    const table = buildChartDataTable([{ date: '', label: '场景指标', value: 1 }], { ...context, ...optionalContext })

    expect(table.headers[0]).toBe('日期')
    expect(table.rows[0]?.[0]).toBe('')
    expect(table.rows[0]?.slice(5)).toEqual(['全部', '全部', '图表聚合数据（非原始明细）'])
  })

  it('选择筛选维度但未选择值时仍标为全部', () => {
    const table = buildChartDataTable([{ date: '', label: '数据点', value: 1 }], {
      ...context,
      dimensionColumn: '地区',
      dimensionValue: ''
    })

    expect(table.rows[0]?.slice(5, 7)).toEqual(['地区', '全部'])
  })

  it('没有点位时仅返回中文表头，不伪造数据行', () => {
    expect(buildChartDataTable([], context)).toEqual({
      headers: ['日期', '数据点', '指标', '数值', '聚合方式', '筛选维度', '筛选值', '数据范围'],
      rows: []
    })
  })
})

describe('图表数据 CSV 转换', () => {
  it('使用 UTF-8 BOM 和 CRLF，并保持中文内容和数值精度', () => {
    const table = buildChartDataTable([
      { date: '2026-12-18', label: '12月18日', value: 1234.567890123 },
      { date: '2026-12-16', label: '12月16日', value: 0 }
    ], context)

    expect(buildChartDataCsv(table)).toBe(
      '\uFEFF日期,数据点,指标,数值,聚合方式,筛选维度,筛选值,数据范围\r\n'
      + '2026-12-18,12月18日,销售额,1234.567890123,求和,全部,全部,图表聚合数据（非原始明细）\r\n'
      + '2026-12-16,12月16日,销售额,0,求和,全部,全部,图表聚合数据（非原始明细）'
    )
  })

  it('将 null 与非有限数值序列化为空单元格', () => {
    const table = buildChartDataTable([
      { date: '', label: '空值', value: null },
      { date: '', label: '非数值', value: Number.NaN },
      { date: '', label: '正无穷', value: Number.POSITIVE_INFINITY },
      { date: '', label: '负无穷', value: Number.NEGATIVE_INFINITY }
    ], context)

    expect(buildChartDataCsv(table)).toBe(
      '\uFEFF日期,数据点,指标,数值,聚合方式,筛选维度,筛选值,数据范围\r\n'
      + ',空值,销售额,,求和,全部,全部,图表聚合数据（非原始明细）\r\n'
      + ',非数值,销售额,,求和,全部,全部,图表聚合数据（非原始明细）\r\n'
      + ',正无穷,销售额,,求和,全部,全部,图表聚合数据（非原始明细）\r\n'
      + ',负无穷,销售额,,求和,全部,全部,图表聚合数据（非原始明细）'
    )
  })

  it.each([
    ['带,逗号', '"带,逗号"'],
    ['带"引号', '"带""引号"'],
    ['第一行\n第二行', '"第一行\n第二行"'],
    ['第一行\r第二行', '"第一行\r第二行"'],
    ['第一行\r\n第二行', '"第一行\r\n第二行"'],
    ['逗号,和"引号"\n换行', '"逗号,和""引号""\n换行"']
  ])('正确转义 CSV 特殊文本：%j', (text, expected) => {
    expect(buildChartDataCsv({ headers: ['文本'], rows: [[text]] })).toBe(`\uFEFF文本\r\n${expected}`)
  })

  it.each([
    ['=1+1', "'=1+1"],
    ['+SUM(A1:A2)', "'+SUM(A1:A2)"],
    ['-1+2', "'-1+2"],
    ['@SUM(A1:A2)', "'@SUM(A1:A2)"],
    [' =1+1', "' =1+1"],
    ['\t+1', "'\t+1"],
    ['\uFEFF-1', "'\uFEFF-1"],
    [' \t\uFEFF@危险', "' \t\uFEFF@危险"],
    ['\n=危险', '"\'\n=危险"']
  ])('为含可选空白或 BOM 的公式前缀添加单引号：%j', (text, expected) => {
    expect(buildChartDataCsv({ headers: ['文本'], rows: [[text]] })).toBe(`\uFEFF文本\r\n${expected}`)
  })

  it('同样防护表头，并在公式防护后转义逗号和双引号', () => {
    expect(buildChartDataCsv({
      headers: ['=指标名称'],
      rows: [[' =HYPERLINK("地址","名称")']]
    })).toBe('\uFEFF\'=指标名称\r\n"\' =HYPERLINK(""地址"",""名称"")"')
  })

  it('仅防护文本，真实负数与普通文本保持原样', () => {
    expect(buildChartDataCsv({
      headers: ['真实负数', '文本负数', '普通文本'],
      rows: [[-1234.56789, '-1234.56789', '销售额=收入-退款']]
    })).toBe('\uFEFF真实负数,文本负数,普通文本\r\n-1234.56789,\'-1234.56789,销售额=收入-退款')
  })

  it('空表格仍导出带 BOM 的中文表头', () => {
    expect(buildChartDataCsv(buildChartDataTable([], context)))
      .toBe('\uFEFF日期,数据点,指标,数值,聚合方式,筛选维度,筛选值,数据范围')
  })
})
