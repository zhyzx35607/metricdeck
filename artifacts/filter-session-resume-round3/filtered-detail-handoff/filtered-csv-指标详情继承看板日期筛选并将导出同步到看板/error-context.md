# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: filtered-csv.spec.ts >> 指标详情继承看板日期筛选并将导出同步到看板
- Location: e2e/filtered-csv.spec.ts:121:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: expect(locator).toHaveText(expected) failed

Locator: getByTestId('metric-detail-dialog').getByRole('region', { name: '指标观测历史' }).locator('tbody tr').locator('td:first-child')
Expected: ["2026-11-30"]
Error: Test timeout of 30000ms exceeded.

Call log:
  - Expect "toHaveText" getByTestId('metric-detail-dialog').getByRole('region', { name: '指标观测历史' }).locator('tbody tr').locator('td:first-child') with timeout 5000ms
  - waiting for getByTestId('metric-detail-dialog').getByRole('region', { name: '指标观测历史' }).locator('tbody tr').locator('td:first-child')
  - Test timeout of 30000ms exceeded.

```

# Page snapshot

```yaml
- generic [ref=e3]:
  - main [ref=e6]:
    - generic [ref=e7]:
      - generic [ref=e8]:
        - generic [ref=e9]: MD
        - generic [ref=e10]:
          - generic [ref=e11]: Northstar · 收入运营
          - heading "Northstar 收入与成本目标" [level=1] [ref=e12]
      - group "切换仪表盘场景" [ref=e13]:
        - button "智慧生态园区" [ref=e14] [cursor=pointer]
        - button "AI 算力集群" [ref=e15] [cursor=pointer]
        - button "供应链" [ref=e16] [cursor=pointer]
        - button "市场风险" [ref=e17] [cursor=pointer]
        - button "智能体评测" [ref=e18] [cursor=pointer]
        - button "收入与成本目标" [pressed] [ref=e19] [cursor=pointer]
      - generic [ref=e20]:
        - generic [ref=e21]: 静态快照 · 10:15:00 UTC
        - button "赛博暗色" [ref=e24] [cursor=pointer]
        - button "缩放：适配" [ref=e25] [cursor=pointer]
        - button "⛶ 全屏演示" [ref=e26] [cursor=pointer]
        - button "逐卡演示" [ref=e27] [cursor=pointer]
        - button "CSV 指标分析" [ref=e28] [cursor=pointer]
        - generic [ref=e29]:
          - button "导出看板 CSV（3 条）" [ref=e30] [cursor=pointer]
          - generic [ref=e31]:
            - text: 导出顺序
            - combobox "导出顺序" [ref=e32]:
              - option "日期升序" [selected]
              - option "日期降序"
        - button "比较仪表盘" [ref=e33] [cursor=pointer]
        - button "看板周期对比" [ref=e34] [cursor=pointer]
        - button "导出 PDF 报告" [ref=e35] [cursor=pointer]
        - button "创建公式指标" [ref=e36] [cursor=pointer]
        - button "业务事件" [ref=e37] [cursor=pointer]
        - button "会议备注" [ref=e38] [cursor=pointer]
        - button "保存快照" [ref=e39] [cursor=pointer]
        - button "快照对比" [ref=e40] [cursor=pointer]
        - button "分享快照" [ref=e41] [cursor=pointer]
        - generic [ref=e42]:
          - button "复制当前视图链接" [ref=e43] [cursor=pointer]
          - status
        - button "键盘快捷键" [ref=e44] [cursor=pointer]: "?"
        - button "编辑布局" [ref=e45] [cursor=pointer]
        - button "⚙ 实时工作台" [ref=e46] [cursor=pointer]
    - region "关键绩效指标" [ref=e47]:
      - article [ref=e48]:
        - generic [ref=e49]:
          - generic [ref=e50]: 季度收入
          - generic [ref=e51]:
            - generic [ref=e52]: ▲
            - text: 18.4%
        - generic [ref=e53]:
          - generic [ref=e54]:
            - generic [ref=e55]: 640,000
            - generic [ref=e56]: $
          - img "季度收入 迷你趋势图" [ref=e57]
        - status [ref=e59]: 尚未设置本周或本月目标，请点击“设置目标”配置。
        - generic [ref=e60]:
          - generic [ref=e61]: 累计指标
          - button "设置目标" [ref=e62] [cursor=pointer]
        - generic "640,000 $在已配置的阈值范围内。" [ref=e63]:
          - strong [ref=e64]: 正常
      - article [ref=e65]:
        - generic [ref=e66]:
          - generic [ref=e67]: 季度订单
          - generic [ref=e68]:
            - generic [ref=e69]: ▲
            - text: 12.6%
        - generic [ref=e70]:
          - generic [ref=e71]:
            - generic [ref=e72]: 7,000
            - generic [ref=e73]: 单
          - img "季度订单 迷你趋势图" [ref=e74]
        - status [ref=e76]: 尚未设置本周或本月目标，请点击“设置目标”配置。
        - generic [ref=e77]:
          - generic [ref=e78]: 累计指标
          - button "设置目标" [ref=e79] [cursor=pointer]
        - generic "变化 12.6% 在已配置的上升阈值范围内。" [ref=e80]:
          - strong [ref=e81]: 正常
      - article [ref=e82]:
        - generic [ref=e83]:
          - generic [ref=e84]: 季度访客
          - generic [ref=e85]:
            - generic [ref=e86]: ▲
            - text: 9.8%
        - generic [ref=e87]:
          - generic [ref=e88]:
            - generic [ref=e89]: 66,667
            - generic [ref=e90]: 人
          - img "季度访客 迷你趋势图" [ref=e91]
        - status [ref=e93]: 尚未设置本周或本月目标，请点击“设置目标”配置。
        - generic [ref=e94]:
          - generic [ref=e95]: 累计指标
          - button "设置目标" [ref=e96] [cursor=pointer]
        - generic "66,667 人在已配置的阈值范围内。" [ref=e97]:
          - strong [ref=e98]: 正常
      - article [ref=e99]:
        - generic [ref=e100]:
          - generic [ref=e101]: 每单成本
          - generic [ref=e102]:
            - generic [ref=e103]: ▼
            - text: 4.2%
        - generic [ref=e104]:
          - generic [ref=e105]:
            - generic [ref=e106]: —
            - generic [ref=e107]: $ / 单
          - img "每单成本 迷你趋势图" [ref=e108]
        - status [ref=e109]: 尚未设置本周或本月目标，请点击“设置目标”配置。
        - generic [ref=e110]:
          - generic [ref=e111]: 当前指标值
          - button "设置目标" [ref=e112] [cursor=pointer]
          - generic [ref=e113]: 最低 0 · 最高 0
        - generic "连续 1 次未收到数据（达到 1 次触发预警）。" [ref=e114]:
          - strong [ref=e115]: 警告
    - region "指标告警与注释" [ref=e117]:
      - generic [ref=e118]:
        - generic [ref=e119]:
          - generic [ref=e120]: 指标状态
          - strong [ref=e121]: 预警
          - paragraph [ref=e122]: 2 项指标 · 预警 · 连续 1 次未收到数据（达到 1 次触发预警）。
        - paragraph [ref=e123]: 15:38:18 UTC · 季度访客状态由警告变为正常：66,667 人在已配置的阈值范围内。
        - generic "当前异常指标" [ref=e124]:
          - button "每单成本，当前值 暂无数值，连续 1 次未收到数据（达到 1 次触发预警）。，查看趋势" [ref=e125] [cursor=pointer]:
            - strong [ref=e126]: 每单成本
            - generic [ref=e127]: 当前 暂无数值
            - generic [ref=e128]: 连续 1 次未收到数据（达到 1 次触发预警）。
            - generic [ref=e129]: 查看趋势 →
          - button "平均订单金额，当前值 暂无数值，当前没有可用于判断此阈值的数值。，查看趋势" [ref=e130] [cursor=pointer]:
            - strong [ref=e131]: 平均订单金额
            - generic [ref=e132]: 当前 暂无数值
            - generic [ref=e133]: 当前没有可用于判断此阈值的数值。
            - generic [ref=e134]: 查看趋势 →
      - generic [ref=e135]:
        - group [ref=e136]:
          - generic "配置阈值" [ref=e137] [cursor=pointer]
          - option "数值" [selected]
          - option "变化百分比"
          - option "数据缺失"
          - option "高于" [selected]
          - option "低于"
          - option "数值"
          - option "变化百分比" [selected]
          - option "数据缺失"
          - option "高于" [selected]
          - option "低于"
          - option "数值" [selected]
          - option "变化百分比"
          - option "数据缺失"
          - option "高于" [selected]
          - option "低于"
          - option "数值"
          - option "变化百分比"
          - option "数据缺失" [selected]
          - option "数值" [selected]
          - option "变化百分比"
          - option "数据缺失"
          - option "高于" [selected]
          - option "低于"
        - group [ref=e138]:
          - generic "添加注释" [ref=e139] [cursor=pointer]
          - option "整个仪表盘" [selected]
          - option "季度收入"
          - option "季度订单"
          - option "季度访客"
          - option "每单成本"
          - option "平均订单金额"
        - button "导出注释 CSV" [ref=e140] [cursor=pointer]
    - generic [ref=e142]:
      - generic [ref=e143]: 趋势日期范围
      - generic [ref=e144]:
        - text: 开始日期
        - textbox "开始日期" [ref=e145]: 2026-11-30
      - generic [ref=e146]:
        - text: 结束日期
        - textbox "结束日期" [ref=e147]: 2026-11-30
      - button "清除筛选" [ref=e148] [cursor=pointer]
      - generic [ref=e149]: 按日期范围内的观测快照重新计算卡片和趋势；累计指标展示范围内最新快照。
    - region "仪表盘网格" [ref=e150]:
      - generic [ref=e151]:
        - generic [ref=e155]:
          - generic [ref=e156]:
            - generic [ref=e157]:
              - heading "季度收入与订单趋势" [level=3] [ref=e158]
              - paragraph [ref=e159]: 当前季度累计收入与订单量
            - generic [ref=e160]:
              - generic [ref=e161]: 季度收入 ($)
              - generic [ref=e163]: 季度订单 (单)
              - generic [ref=e165]: 阈值 700000 $
              - button "业务事件" [ref=e166] [cursor=pointer]
              - button "下载图片" [ref=e167] [cursor=pointer]
          - generic [ref=e169]:
            - button "基准对比" [ref=e170] [cursor=pointer]
            - generic [ref=e171]:
              - generic [ref=e172]: 基准日
              - combobox "基准日" [ref=e173]:
                - option "2026-11-30" [selected]
            - generic [ref=e174]: 各指标基准日均设为 100
          - generic [ref=e175]:
            - generic [ref=e176]:
              - generic [ref=e177]: 标线名称
              - textbox "目标标线名称" [ref=e178]:
                - /placeholder: 目标线
                - text: 目标线
            - generic [ref=e179]:
              - generic [ref=e180]: 目标值
              - spinbutton "趋势图目标值" [ref=e181]
            - generic [ref=e182]:
              - generic [ref=e183]: 指标
              - combobox "目标指标" [ref=e184]:
                - option "季度收入" [selected]
                - option "季度订单"
            - generic [ref=e185]:
              - generic [ref=e186]: 达标方向
              - combobox "达标方向" [ref=e187]:
                - option "越高越好" [selected]
                - option "越低越好"
            - button "保存目标" [disabled] [ref=e188]
          - generic [ref=e189]:
            - strong [ref=e190]: 警告
            - generic [ref=e191]: 连续 1 次未收到数据（达到 1 次触发预警）。，有 2 项指标告警。
          - img "季度收入与订单趋势" [ref=e193]:
            - generic [ref=e194]:
              - generic [ref=e195]: "707200"
              - generic [ref=e196]: "8050"
            - generic [ref=e197]:
              - generic [ref=e198]: "688600"
              - generic [ref=e199]: "7525"
            - generic [ref=e200]:
              - generic [ref=e201]: "670000"
              - generic [ref=e202]: "7000"
            - generic [ref=e203]:
              - generic [ref=e204]: "651400"
              - generic [ref=e205]: "6475"
            - generic [ref=e206]:
              - generic [ref=e207]: "632800"
              - generic [ref=e208]: "5950"
            - generic [ref=e209]: 警戒 700000 $
            - generic [ref=e211]:
              - generic [ref=e212]: 2026-11-30
              - button "查看 2026-11-30 趋势明细，季度收入 640000 $，季度订单 7000 单" [ref=e216] [cursor=pointer]
            - generic "业务事件标记"
        - article [ref=e219]:
          - generic [ref=e221]:
            - text: 目标进度
            - heading "本期指标目标" [level=2] [ref=e222]
          - paragraph [ref=e223]: 打开指标详情即可设置周目标或月目标。
        - generic [ref=e226]:
          - generic [ref=e227]:
            - generic [ref=e228]:
              - heading "运行日志" [level=3] [ref=e229]
              - paragraph [ref=e230]: 1 条提醒符合当前筛选条件
            - tablist "提醒级别筛选" [ref=e231]:
              - button "全部 1" [ref=e232] [cursor=pointer]:
                - text: 全部
                - generic [ref=e233]: "1"
              - button "严重 0" [ref=e234] [cursor=pointer]:
                - text: 严重
                - generic [ref=e235]: "0"
              - button "警告 1" [ref=e236] [cursor=pointer]:
                - text: 警告
                - generic [ref=e237]: "1"
              - button "提示 0" [ref=e238] [cursor=pointer]:
                - text: 提示
                - generic [ref=e239]: "0"
          - list [ref=e240]:
            - listitem [ref=e241]:
              - generic [ref=e242]:
                - generic [ref=e243]: 警告
                - generic [ref=e244]: 交易撮合
                - time [ref=e245]: 10:12:03
              - paragraph [ref=e246]: 撮合尾部延迟超出模拟预算。
        - article [ref=e249]:
          - heading "SLA 达标率 · 多环仪表" [level=2] [ref=e251]
          - img "SLA 仪表组" [ref=e252]:
            - button "收入接入：99.98% · SLA ≥ 99.95% · 符合要求" [ref=e253] [cursor=pointer]:
              - generic: 收入接入 · 99.98% / 99.95% SLA
            - button "销售管道：97.2% · SLA ≥ 95% · 符合要求" [ref=e256] [cursor=pointer]:
              - generic: 销售管道 · 97.2% / 95% SLA
            - button "订单预订：96.5% · SLA ≥ 99% · 低于目标" [ref=e259] [cursor=pointer]:
              - generic: 订单预订 · 96.5% / 99% SLA
          - status [ref=e262]: 聚焦或选择图表标记以查看详情
        - article [ref=e265]:
          - heading "延迟百分位 · 箱线与小提琴图" [level=2] [ref=e267]
          - img "箱线图和小提琴图" [ref=e268]:
            - button "销售管道 · 第 50 百分位 19.55 · 第 90 百分位 29.00 · 第 95 百分位 49.30 · 第 99 百分位 59.94" [ref=e269] [cursor=pointer]:
              - generic: 销售管道
            - button "订单预订 · 第 50 百分位 37.55 · 第 90 百分位 47.00 · 第 95 百分位 75.30 · 第 99 百分位 85.94" [ref=e275] [cursor=pointer]:
              - generic: 订单预订
            - button "收入台账 · 第 50 百分位 55.55 · 第 90 百分位 65.00 · 第 95 百分位 101.30 · 第 99 百分位 111.94" [ref=e281] [cursor=pointer]:
              - generic: 收入台账
          - status [ref=e287]: 聚焦或选择图表标记以查看详情
        - article [ref=e290]:
          - heading "流向路径 · 桑基图" [level=2] [ref=e292]
          - img "桑基流向图" [ref=e293]:
            - 'button "收入接入 → 销售管道: 28" [ref=e294] [cursor=pointer]'
            - 'button "收入接入 → 订单预订: 58" [ref=e295] [cursor=pointer]'
            - 'button "销售管道 → 收入台账: 28" [ref=e296] [cursor=pointer]'
            - 'button "订单预订 → 收入台账: 58" [ref=e297] [cursor=pointer]'
            - generic [ref=e298]: 收入接入
            - generic [ref=e300]: 销售管道
            - generic [ref=e302]: 订单预订
            - generic [ref=e304]: 收入台账
          - status [ref=e306]: 聚焦或选择图表标记以查看详情
    - region "仪表盘会议备注" [ref=e307]:
      - region "仪表盘 Northstar 收入与成本目标 的会议备注" [ref=e308]:
        - generic [ref=e309]:
          - generic [ref=e310]:
            - heading "会议备注" [level=2] [ref=e311]
            - paragraph [ref=e312]: 记录本次复盘结论、负责人和后续行动
          - generic [ref=e313]:
            - button "新增备注" [ref=e314] [cursor=pointer]
            - button "历史记录（0）" [ref=e315] [cursor=pointer]
  - dialog "季度收入" [ref=e316]:
    - banner [ref=e317]:
      - generic [ref=e318]:
        - paragraph [ref=e319]: 指标目标
        - heading "季度收入" [level=2] [ref=e320]
      - button "关闭指标详情" [ref=e321] [cursor=pointer]: ×
    - region "指标观测历史" [ref=e322]:
      - generic [ref=e323]:
        - heading "历史观测" [level=3] [ref=e324]
        - button "导出时间序列 CSV" [ref=e325] [cursor=pointer]
      - paragraph [ref=e326]: 目标设置与只读观测记录分别保存。
      - table [ref=e327]:
        - rowgroup [ref=e328]:
          - row [ref=e329]:
            - columnheader "日期" [ref=e330]
            - columnheader "观测值" [ref=e331]
        - rowgroup [ref=e332]:
          - row [ref=e333]:
            - cell "2026-11-30" [ref=e334]
            - cell "640,000 $" [ref=e335]
    - region "本期与上期对比" [ref=e336]:
      - generic [ref=e338]:
        - heading "本期与上期对比" [level=3] [ref=e339]
        - paragraph [ref=e340]: 本期范围与仪表盘趋势同步，上期可独立选择；沿用指标原有聚合口径。
      - generic [ref=e341]:
        - generic [ref=e342]:
          - heading "本期" [level=4] [ref=e343]
          - generic [ref=e344]:
            - text: 开始日期
            - textbox "开始日期" [ref=e345]: 2026-11-30
          - generic [ref=e346]:
            - text: 结束日期
            - textbox "结束日期" [active] [ref=e347]: 2026-11-30
          - paragraph [ref=e348]: 2026-11-30 至 2026-11-30
        - generic [ref=e349]:
          - heading "上期" [level=4] [ref=e350]
          - generic [ref=e351]:
            - text: 开始日期
            - textbox "开始日期" [ref=e352]: 2026-11-29
          - generic [ref=e353]:
            - text: 结束日期
            - textbox "结束日期" [ref=e354]: 2026-11-29
          - paragraph [ref=e355]: 2026-11-29 至 2026-11-29
          - button "恢复相邻周期" [ref=e356]
      - generic [ref=e357]:
        - article [ref=e358]:
          - heading "本期数值" [level=4] [ref=e359]
          - paragraph [ref=e360]: 360,000 $
          - text: 2026-11-30 至 2026-11-30
        - article [ref=e361]:
          - heading "上期数值" [level=4] [ref=e362]
          - paragraph [ref=e363]: 暂无数据
          - text: 2026-11-29 至 2026-11-29
        - article [ref=e364]:
          - heading "差额" [level=4] [ref=e365]
          - paragraph [ref=e366]: —
        - article [ref=e367]:
          - heading "变化比例" [level=4] [ref=e368]
          - paragraph [ref=e369]: —
      - group "周期数据覆盖" [ref=e370]:
        - article [ref=e371]:
          - heading "本期覆盖" [level=4] [ref=e372]
          - paragraph [ref=e373]: 已记录 1 / 1 天
          - text: 有效值 1 条 · 缺失值 0 条
        - article [ref=e374]:
          - heading "上期覆盖" [level=4] [ref=e375]
          - paragraph [ref=e376]: 已记录 0 / 1 天
          - text: 有效值 0 条 · 缺失值 0 条
        - paragraph [ref=e377]: 已记录天数按日期去重；未记录日期不计为缺失值。
      - status [ref=e378]: 上期暂无数据，无法计算变化比例。
      - generic [ref=e379]:
        - button "复制周期对比链接" [ref=e380]
        - status
    - region "季度收入 目标设置" [ref=e381]:
      - generic [ref=e382]:
        - generic [ref=e383]:
          - paragraph [ref=e384]: 指标目标
          - heading "季度收入" [level=2] [ref=e385]
          - paragraph [ref=e386]: 本月目标
        - button "关闭目标设置" [ref=e387] [cursor=pointer]: ×
      - generic [ref=e388]:
        - generic [ref=e389]:
          - text: 周期
          - combobox "周期" [ref=e390]:
            - option "本周"
            - option "本月" [selected]
        - generic [ref=e391]:
          - text: 目标值
          - generic [ref=e392]: （$）
          - spinbutton "目标值 （$）" [ref=e393]: "396000"
        - generic [ref=e394]:
          - text: 改善方向
          - combobox "改善方向" [ref=e395]:
            - option "越高越好" [selected]
            - option "越低越好"
        - button "设置目标" [ref=e396] [cursor=pointer]
      - generic [ref=e397]:
        - paragraph [ref=e398]: 尚未设置本月目标，以下为目标预览。
        - generic [ref=e399]:
          - generic [ref=e400]:
            - generic [ref=e401]: 本期当前值
            - strong [ref=e402]: 360,000 $
          - generic [ref=e403]:
            - generic [ref=e404]: 目标值预览
            - strong [ref=e405]: 396,000 $
          - generic [ref=e406]:
            - generic [ref=e407]: 预计完成进度
            - strong [ref=e408]: 91%
        - progressbar "季度收入 目标预览完成进度" [ref=e409]
        - paragraph [ref=e411]: 还差 36,000 $
        - paragraph [ref=e412]: 尚未设置本月目标
        - paragraph [ref=e413]: 本月：2026-11-01 至 2026-11-30
        - paragraph [ref=e414]: 统计口径：求和，按本期累计值差计算
    - region "业务事件" [ref=e415]:
      - generic [ref=e416]:
        - heading "指标业务事件" [level=3] [ref=e417]
        - button "添加事件" [ref=e419] [cursor=pointer]
      - paragraph [ref=e420]: 为此指标添加促销、停业或发布事件，复盘同期变化。
```

# Test source

```ts
  51  |     '2026-03-13,59,线上商城',
  52  |     '2026-03-14,63,线上商城'
  53  |   ].join('\r\n'))
  54  |   await expect(page.getByTestId('csv-export-filtered-details-status')).toHaveText('已下载 7 行筛选明细（2026-03-08 至 2026-03-14）。')
  55  |   expect(browserErrors).toEqual([])
  56  | })
  57  | 
  58  | test('指标详情时间序列 CSV 按本期导出样例观测', async ({ page }, testInfo) => {
  59  |   const browserErrors = monitorBrowserErrors(page)
  60  |   await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'))
  61  |   await page.goto('/')
  62  |   await page.getByTestId('scenario-revenue-example').click()
  63  |   await page.getByTestId('metric-detail-open-metric-revenue').click()
  64  | 
  65  |   const dialog = page.getByTestId('metric-detail-dialog')
  66  |   const currentStart = dialog.getByTestId('comparison-current-start')
  67  |   const currentEnd = dialog.getByTestId('comparison-current-end')
  68  |   const exportButton = dialog.getByTestId('metric-detail-export-csv')
  69  |   const observations = dialog.getByRole('region', { name: '指标观测历史' }).locator('tbody tr')
  70  | 
  71  |   async function expectDownload(filename: string, rows: string[]) {
  72  |     const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  73  |     expect(download.suggestedFilename()).toBe(filename)
  74  |     const path = testInfo.outputPath(filename)
  75  |     await download.saveAs(path)
  76  |     const bytes = await readFile(path)
  77  |     expect(bytes).toEqual(Buffer.from(['\uFEFF日期,指标值', ...rows].join('\r\n'), 'utf8'))
  78  |   }
  79  | 
  80  |   await currentStart.fill('')
  81  |   await currentEnd.fill('')
  82  |   await expect(observations.locator('td:first-child')).toHaveText(['2026-10-01', '2026-10-31', '2026-11-30', '2026-12-14'])
  83  |   await expect(observations.locator('td:last-child')).toHaveText(['0 $', '280,000 $', '640,000 $', '720,000 $'])
  84  | 
  85  |   await currentStart.fill('2026-10-31')
  86  |   await currentEnd.fill('2026-11-30')
  87  |   await expect(observations.locator('td:first-child')).toHaveText(['2026-10-31', '2026-11-30'])
  88  |   const filteredFilename = 'metricdeck-季度收入-2026-10-31_2026-11-30.csv'
  89  |   const filteredRows = ['2026-10-31,280000', '2026-11-30,640000']
  90  |   await expectDownload(filteredFilename, filteredRows)
  91  | 
  92  |   await dialog.getByTestId('comparison-previous-start').fill('2026-10-01')
  93  |   await dialog.getByTestId('comparison-previous-end').fill('2026-10-01')
  94  |   await expect(dialog.getByTestId('comparison-previous-period')).toHaveText('2026-10-01 至 2026-10-01')
  95  |   await expectDownload(filteredFilename, filteredRows)
  96  | 
  97  |   await currentEnd.fill('2026-12-14')
  98  |   await currentStart.fill('2026-12-14')
  99  |   await expect(observations.locator('td:first-child')).toHaveText(['2026-12-14'])
  100 |   await expectDownload('metricdeck-季度收入-2026-12-14_2026-12-14.csv', ['2026-12-14,720000'])
  101 | 
  102 |   await dialog.getByTestId('metric-detail-close').click()
  103 |   await page.getByTestId('metric-detail-open-metric-cost-per-order').click()
  104 |   await expectDownload('metricdeck-每单成本-2026-12-14_2026-12-14.csv', ['2026-12-14,12.4'])
  105 | 
  106 |   await currentStart.fill('')
  107 |   await currentEnd.fill('')
  108 |   await currentStart.fill('2026-12-15')
  109 |   await currentEnd.fill('2026-12-16')
  110 |   await expect(observations).toHaveCount(0)
  111 |   await expect(exportButton).toBeDisabled()
  112 |   await expect(dialog.getByTestId('metric-detail-export-empty')).toHaveText('当前日期范围内没有带日期的观测记录，无法导出时间序列。')
  113 |   await page.screenshot({ path: testInfo.outputPath('metric-detail-zero-results.png'), fullPage: true })
  114 |   await Promise.all([
  115 |     expect(page.waitForEvent('download', { timeout: 500 })).rejects.toThrow(errors.TimeoutError),
  116 |     exportButton.evaluate(button => (button as HTMLButtonElement).click())
  117 |   ])
  118 |   expect(browserErrors).toEqual([])
  119 | })
  120 | 
  121 | test('指标详情继承看板日期筛选并将导出同步到看板', async ({ page }, testInfo) => {
  122 |   const browserErrors = monitorBrowserErrors(page)
  123 |   await page.goto('/')
  124 |   await page.getByTestId('scenario-revenue-example').click()
  125 | 
  126 |   const dashboardStart = page.getByTestId('derived-date-start')
  127 |   const dashboardEnd = page.getByTestId('derived-date-end')
  128 |   await dashboardStart.fill('2026-10-01')
  129 |   await dashboardEnd.fill('2026-10-31')
  130 | 
  131 |   await page.getByTestId('metric-detail-open-metric-revenue').click()
  132 |   const dialog = page.getByTestId('metric-detail-dialog')
  133 |   const currentStart = dialog.getByTestId('comparison-current-start')
  134 |   const currentEnd = dialog.getByTestId('comparison-current-end')
  135 |   const exportButton = dialog.getByTestId('metric-detail-export-csv')
  136 |   const observations = dialog.getByRole('region', { name: '指标观测历史' }).locator('tbody tr')
  137 | 
  138 |   await expect(currentStart).toHaveValue('2026-10-01')
  139 |   await expect(currentEnd).toHaveValue('2026-10-31')
  140 |   await expect(observations.locator('td:first-child')).toHaveText(['2026-10-01', '2026-10-31'])
  141 |   await page.screenshot({ path: testInfo.outputPath('filtered-detail-2026-10.png'), fullPage: true })
  142 |   await expectDownload('metricdeck-季度收入-2026-10-01_2026-10-31.csv', [
  143 |     '2026-10-01,0',
  144 |     '2026-10-31,280000'
  145 |   ])
  146 | 
  147 |   await currentStart.fill('2026-11-30')
  148 |   await currentEnd.fill('2026-11-30')
  149 |   await expect(dashboardStart).toHaveValue('2026-11-30')
  150 |   await expect(dashboardEnd).toHaveValue('2026-11-30')
> 151 |   await expect(observations.locator('td:first-child')).toHaveText(['2026-11-30'])
      |                                                        ^ Error: expect(locator).toHaveText(expected) failed
  152 |   await page.screenshot({ path: testInfo.outputPath('filtered-detail-2026-11.png'), fullPage: true })
  153 |   await expectDownload('metricdeck-季度收入-2026-11-30_2026-11-30.csv', ['2026-11-30,640000'])
  154 | 
  155 |   await page.getByTestId('metric-detail-close').click()
  156 |   await expect(dialog).not.toBeVisible()
  157 |   await expect(dashboardStart).toHaveValue('2026-11-30')
  158 |   await expect(dashboardEnd).toHaveValue('2026-11-30')
  159 |   await page.reload()
  160 |   await expect(dashboardStart).toHaveValue('2026-11-30')
  161 |   await expect(dashboardEnd).toHaveValue('2026-11-30')
  162 |   await page.getByTestId('metric-detail-open-metric-revenue').click()
  163 |   await expect(currentStart).toHaveValue('2026-11-30')
  164 |   await expect(currentEnd).toHaveValue('2026-11-30')
  165 |   await expect(observations.locator('td:first-child')).toHaveText(['2026-11-30'])
  166 |   await expect(observations).toContainText('640,000')
  167 |   await page.getByTestId('metric-detail-close').click()
  168 |   await page.getByTestId('derived-date-clear').click()
  169 |   await expect(dashboardStart).toHaveValue('')
  170 |   await expect(dashboardEnd).toHaveValue('')
  171 |   await page.reload()
  172 |   await expect(dashboardStart).toHaveValue('')
  173 |   await expect(dashboardEnd).toHaveValue('')
  174 |   expect(browserErrors).toEqual([])
  175 | 
  176 |   async function expectDownload(filename: string, rows: string[]) {
  177 |     const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  178 |     expect(download.suggestedFilename()).toBe(filename)
  179 |     const path = testInfo.outputPath(filename)
  180 |     await download.saveAs(path)
  181 |     const bytes = await readFile(path)
  182 |     expect(bytes).toEqual(Buffer.from(['\uFEFF日期,指标值', ...rows].join('\r\n'), 'utf8'))
  183 |   }
  184 | })
  185 | 
```