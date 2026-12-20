# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: formula-builder.spec.ts >> creates, previews, saves, places, and reloads a derived revenue metric
- Location: e2e/formula-builder.spec.ts:3:1

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: locator.fill: Target page, context or browser has been closed
```

# Page snapshot

```yaml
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
        - button "导出看板 CSV（13 条）" [ref=e30] [cursor=pointer]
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
        - generic [ref=e50]: Revenue per order
        - generic [ref=e51]:
          - generic [ref=e52]: ▼
          - text: 1.6%
      - generic [ref=e53]:
        - generic [ref=e54]:
          - generic [ref=e55]: "90.00"
          - generic [ref=e56]: $
        - img "Revenue per order 迷你趋势图" [ref=e57]
      - status [ref=e61]: 尚未设置本周或本月目标，请点击“设置目标”配置。
      - generic [ref=e62]:
        - generic [ref=e63]: 当前指标值
        - button "设置目标" [ref=e64] [cursor=pointer]
        - generic [ref=e65]: 最低 90 · 最高 91.429
      - generic "90 $在已配置的阈值范围内。" [ref=e66]:
        - strong [ref=e67]: 正常
    - article [ref=e68]:
      - generic [ref=e69]:
        - generic [ref=e70]: Conversion rate
        - generic [ref=e71]:
          - generic [ref=e72]: ▼
          - text: 23.8%
      - generic [ref=e73]:
        - generic [ref=e74]:
          - generic [ref=e75]: "8.0"
          - generic [ref=e76]: "%"
        - img "Conversion rate 迷你趋势图" [ref=e77]
      - status [ref=e81]: 尚未设置本周或本月目标，请点击“设置目标”配置。
      - generic [ref=e82]:
        - generic [ref=e83]: 当前指标值
        - button "设置目标" [ref=e84] [cursor=pointer]
        - generic [ref=e85]: 最低 8 · 最高 10.5
      - generic "尚未设置阈值。" [ref=e86]:
        - strong [ref=e87]: 正常
    - article [ref=e88]:
      - generic [ref=e89]:
        - generic [ref=e90]: 季度收入
        - generic [ref=e91]:
          - generic [ref=e92]: ▲
          - text: 18.4%
      - generic [ref=e93]:
        - generic [ref=e94]:
          - generic [ref=e95]: 720,000
          - generic [ref=e96]: $
        - img "季度收入 迷你趋势图" [ref=e97]
      - status [ref=e101]: 尚未设置本周或本月目标，请点击“设置目标”配置。
      - generic [ref=e102]:
        - generic [ref=e103]: 累计指标
        - button "设置目标" [ref=e104] [cursor=pointer]
      - generic "720,000 $在已配置的阈值范围内。" [ref=e105]:
        - strong [ref=e106]: 正常
    - article [ref=e107]:
      - generic [ref=e108]:
        - generic [ref=e109]: 季度订单
        - generic [ref=e110]:
          - generic [ref=e111]: ▲
          - text: 12.6%
      - generic [ref=e112]:
        - generic [ref=e113]:
          - generic [ref=e114]: 8,000
          - generic [ref=e115]: 单
        - img "季度订单 迷你趋势图" [ref=e116]
      - status [ref=e120]: 尚未设置本周或本月目标，请点击“设置目标”配置。
      - generic [ref=e121]:
        - generic [ref=e122]: 累计指标
        - button "设置目标" [ref=e123] [cursor=pointer]
      - generic "变化 12.6% 在已配置的上升阈值范围内。" [ref=e124]:
        - strong [ref=e125]: 正常
  - region "指标告警与注释" [ref=e126]:
    - generic [ref=e127]:
      - generic [ref=e128]:
        - generic [ref=e129]: 指标状态
        - strong [ref=e130]: 正常
        - paragraph [ref=e131]: 所有指标状态正常 · 当前无阈值告警
      - paragraph [ref=e132]: 12:01:04 UTC · 平均订单金额状态由警告变为正常：96 $ / 单在已配置的阈值范围内。
    - generic [ref=e133]:
      - group [ref=e134]:
        - generic "配置阈值" [ref=e135] [cursor=pointer]
        - region "指标阈值设置" [ref=e137]:
          - heading "指标阈值" [level=3] [ref=e138]
          - generic [ref=e139]:
            - generic [ref=e140]:
              - strong [ref=e141]: 季度收入
              - button "删除季度收入阈值" [ref=e142] [cursor=pointer]: 删除
            - generic [ref=e143]:
              - text: 规则
              - combobox "季度收入 阈值规则" [ref=e144]:
                - option "数值" [selected]
                - option "变化百分比"
                - option "数据缺失"
            - generic [ref=e145]:
              - text: 方向
              - combobox "季度收入 阈值方向" [ref=e146]:
                - option "高于" [selected]
                - option "低于"
            - generic [ref=e147]:
              - text: 下限 ($)
              - spinbutton "季度收入 下限" [ref=e148]
            - generic [ref=e149]:
              - text: 上限 ($)
              - spinbutton "季度收入 上限" [ref=e150]
            - generic [ref=e151]:
              - generic [ref=e152]: 已有数值规则，设置上下限后替换
              - generic [ref=e153]:
                - text: 预警 ($)
                - spinbutton "季度收入 预警阈值" [ref=e154]: "734400"
              - generic [ref=e155]:
                - text: 严重 ($)
                - spinbutton "季度收入 严重阈值" [ref=e156]: "806400"
          - generic [ref=e157]:
            - generic [ref=e158]:
              - strong [ref=e159]: 季度订单
              - button "删除季度订单阈值" [ref=e160] [cursor=pointer]: 删除
            - generic [ref=e161]:
              - text: 规则
              - combobox "季度订单 阈值规则" [ref=e162]:
                - option "数值"
                - option "变化百分比" [selected]
                - option "数据缺失"
            - generic [ref=e163]:
              - text: 方向
              - combobox "季度订单 阈值方向" [ref=e164]:
                - option "高于" [selected]
                - option "低于"
            - generic [ref=e165]:
              - text: 预警 (%)
              - spinbutton "季度订单 预警阈值" [ref=e166]: "16.6"
            - generic [ref=e167]:
              - text: 严重 (%)
              - spinbutton "季度订单 严重阈值" [ref=e168]: "24.6"
          - generic [ref=e169]:
            - generic [ref=e170]:
              - strong [ref=e171]: 季度访客
              - button "删除季度访客阈值" [ref=e172] [cursor=pointer]: 删除
            - generic [ref=e173]:
              - text: 规则
              - combobox "季度访客 阈值规则" [ref=e174]:
                - option "数值" [selected]
                - option "变化百分比"
                - option "数据缺失"
            - generic [ref=e175]:
              - text: 方向
              - combobox "季度访客 阈值方向" [ref=e176]:
                - option "高于" [selected]
                - option "低于"
            - generic [ref=e177]:
              - text: 下限 (人)
              - spinbutton "季度访客 下限" [ref=e178]
            - generic [ref=e179]:
              - text: 上限 (人)
              - spinbutton "季度访客 上限" [ref=e180]
            - generic [ref=e181]:
              - generic [ref=e182]: 已有数值规则，设置上下限后替换
              - generic [ref=e183]:
                - text: 预警 (人)
                - spinbutton "季度访客 预警阈值" [ref=e184]: "102000"
              - generic [ref=e185]:
                - text: 严重 (人)
                - spinbutton "季度访客 严重阈值" [ref=e186]: "112000"
          - generic [ref=e187]:
            - generic [ref=e188]:
              - strong [ref=e189]: 每单成本
              - button "删除每单成本阈值" [ref=e190] [cursor=pointer]: 删除
            - generic [ref=e191]:
              - text: 规则
              - combobox "每单成本 阈值规则" [ref=e192]:
                - option "数值"
                - option "变化百分比"
                - option "数据缺失" [selected]
            - generic [ref=e193]:
              - text: 预警 缺失次数
              - spinbutton "每单成本 预警阈值" [ref=e194]: "1"
            - generic [ref=e195]:
              - text: 严重 缺失次数
              - spinbutton "每单成本 严重阈值" [ref=e196]: "3"
          - generic [ref=e197]:
            - generic [ref=e198]:
              - strong [ref=e199]: 平均订单金额
              - button "删除平均订单金额阈值" [ref=e200] [cursor=pointer]: 删除
            - generic [ref=e201]:
              - text: 规则
              - combobox "平均订单金额 阈值规则" [ref=e202]:
                - option "数值" [selected]
                - option "变化百分比"
                - option "数据缺失"
            - generic [ref=e203]:
              - text: 方向
              - combobox "平均订单金额 阈值方向" [ref=e204]:
                - option "高于" [selected]
                - option "低于"
            - generic [ref=e205]:
              - text: 下限 ($ / 单)
              - spinbutton "平均订单金额 下限" [ref=e206]
            - generic [ref=e207]:
              - text: 上限 ($ / 单)
              - spinbutton "平均订单金额 上限" [ref=e208]
            - generic [ref=e209]:
              - generic [ref=e210]: 已有数值规则，设置上下限后替换
              - generic [ref=e211]:
                - text: 预警 ($ / 单)
                - spinbutton "平均订单金额 预警阈值" [ref=e212]: "97.92"
              - generic [ref=e213]:
                - text: 严重 ($ / 单)
                - spinbutton "平均订单金额 严重阈值" [ref=e214]: "107.52"
          - generic [ref=e215]:
            - generic [ref=e216]:
              - strong [ref=e217]: Revenue per order
              - button "删除Revenue per order阈值" [ref=e218] [cursor=pointer]: 删除
            - generic [ref=e219]:
              - text: 规则
              - combobox "Revenue per order 阈值规则" [ref=e220]:
                - option "数值" [selected]
                - option "变化百分比"
                - option "数据缺失"
            - generic [ref=e221]:
              - text: 下限 ($)
              - spinbutton "Revenue per order 下限" [ref=e222]
            - generic [ref=e223]:
              - text: 上限 ($)
              - spinbutton "Revenue per order 上限" [ref=e224]
          - generic [ref=e225]:
            - strong [ref=e227]: Conversion rate
            - button "设置阈值" [ref=e228] [cursor=pointer]
      - group [ref=e229]:
        - generic "添加注释" [ref=e230] [cursor=pointer]
        - option "整个仪表盘" [selected]
        - option "季度收入"
        - option "季度订单"
        - option "季度访客"
        - option "每单成本"
        - option "平均订单金额"
        - option "Revenue per order"
        - option "Conversion rate"
      - button "导出注释 CSV" [ref=e231] [cursor=pointer]
  - generic [ref=e232]:
    - generic [ref=e233]:
      - generic [ref=e234]: 趋势日期范围
      - generic [ref=e235]:
        - text: 开始日期
        - textbox "开始日期" [ref=e236]: 2026-11-30
      - generic [ref=e237]:
        - text: 结束日期
        - textbox "结束日期" [ref=e238]: 2026-12-10
      - button "清除筛选" [ref=e239] [cursor=pointer]
      - generic [ref=e240]: 按日期范围内的观测快照重新计算卡片和趋势；累计指标展示范围内最新快照。
    - region "派生指标" [ref=e241]:
      - article [ref=e242]:
        - generic [ref=e243]:
          - generic [ref=e244]:
            - generic [ref=e245]:
              - paragraph [ref=e246]: 派生指标
              - heading "Revenue per order" [level=2] [ref=e247]
            - generic [ref=e248]: "-1.6%"
          - paragraph [ref=e249]: 90.00 $
          - paragraph [ref=e250]: 季度收入 / 季度订单
          - paragraph [ref=e251]: 季度收入 720,000 ÷ 季度订单 8,000
        - generic [ref=e252]:
          - generic [ref=e253]: Revenue per order趋势
          - img "Revenue per order趋势图" [ref=e254]:
            - generic "2026-11-30 · 91.42857142857143$" [ref=e256]
            - generic "2026-12-10 · 90$" [ref=e257]
            - generic [ref=e258]: 90.00 $
      - article [ref=e259]:
        - generic [ref=e260]:
          - generic [ref=e261]:
            - generic [ref=e262]:
              - paragraph [ref=e263]: 派生指标
              - heading "Conversion rate" [level=2] [ref=e264]
            - generic [ref=e265]: "-23.8%"
          - paragraph [ref=e266]: 8.0 %
          - paragraph [ref=e267]: percent(季度订单, 季度访客)
          - paragraph [ref=e268]: 季度订单 8,000 ÷ 季度访客 100,000
        - generic [ref=e269]:
          - generic [ref=e270]: Conversion rate趋势
          - img "Conversion rate趋势图" [ref=e271]:
            - generic "2026-11-30 · 10.499947500262499%" [ref=e273]
            - generic "2026-12-10 · 8%" [ref=e274]
            - generic [ref=e275]: 8.0 %
  - region "仪表盘网格" [ref=e276]:
    - generic [ref=e277]:
      - generic [ref=e281]:
        - generic [ref=e282]:
          - generic [ref=e283]:
            - heading "季度收入与订单趋势" [level=3] [ref=e284]
            - paragraph [ref=e285]: 当前季度累计收入与订单量
          - generic [ref=e286]:
            - generic [ref=e287]: 季度收入 ($)
            - generic [ref=e289]: 季度订单 (单)
            - generic [ref=e291]: 阈值 700000 $
            - button "业务事件" [ref=e292] [cursor=pointer]
            - button "下载图片" [ref=e293] [cursor=pointer]
        - generic [ref=e295]:
          - button "基准对比" [ref=e296] [cursor=pointer]
          - generic [ref=e297]:
            - generic [ref=e298]: 基准日
            - combobox "基准日" [ref=e299]:
              - option "2026-11-30" [selected]
              - option "2026-12-10"
          - generic [ref=e300]: 各指标基准日均设为 100
        - generic [ref=e301]:
          - generic [ref=e302]:
            - generic [ref=e303]: 标线名称
            - textbox "目标标线名称" [ref=e304]:
              - /placeholder: 目标线
              - text: 目标线
          - generic [ref=e305]:
            - generic [ref=e306]: 目标值
            - spinbutton "趋势图目标值" [ref=e307]
          - generic [ref=e308]:
            - generic [ref=e309]: 指标
            - combobox "目标指标" [ref=e310]:
              - option "季度收入" [selected]
              - option "季度订单"
          - generic [ref=e311]:
            - generic [ref=e312]: 达标方向
            - combobox "达标方向" [ref=e313]:
              - option "越高越好" [selected]
              - option "越低越好"
          - button "保存目标" [disabled] [ref=e314]
        - generic [ref=e315]:
          - strong [ref=e316]: 正常
          - generic [ref=e317]: 所有已配置的指标阈值均正常。
        - img "季度收入与订单趋势" [ref=e319]:
          - generic [ref=e320]:
            - generic [ref=e321]: "729600"
            - generic [ref=e322]: "8120"
          - generic [ref=e323]:
            - generic [ref=e324]: "704800"
            - generic [ref=e325]: "7810"
          - generic [ref=e326]:
            - generic [ref=e327]: "680000"
            - generic [ref=e328]: "7500"
          - generic [ref=e329]:
            - generic [ref=e330]: "655200"
            - generic [ref=e331]: "7190"
          - generic [ref=e332]:
            - generic [ref=e333]: "630400"
            - generic [ref=e334]: "6880"
          - generic [ref=e335]: 警戒 700000 $
          - generic [ref=e340]:
            - generic [ref=e341]: 2026-11-30
            - button "查看 2026-11-30 趋势明细，季度收入 640000 $，季度订单 7000 单" [ref=e345] [cursor=pointer]
          - generic [ref=e346]:
            - generic [ref=e347]: 2026-12-10
            - button "查看 2026-12-10 趋势明细，季度收入 720000 $，季度订单 8000 单" [ref=e351] [cursor=pointer]
          - generic "业务事件标记"
      - article [ref=e354]:
        - generic [ref=e356]:
          - text: 目标进度
          - heading "本期指标目标" [level=2] [ref=e357]
        - paragraph [ref=e358]: 打开指标详情即可设置周目标或月目标。
      - generic [ref=e361]:
        - generic [ref=e362]:
          - generic [ref=e363]:
            - heading "运行日志" [level=3] [ref=e364]
            - paragraph [ref=e365]: 1 条提醒符合当前筛选条件
          - tablist "提醒级别筛选" [ref=e366]:
            - button "全部 1" [ref=e367] [cursor=pointer]:
              - text: 全部
              - generic [ref=e368]: "1"
            - button "严重 0" [ref=e369] [cursor=pointer]:
              - text: 严重
              - generic [ref=e370]: "0"
            - button "警告 1" [ref=e371] [cursor=pointer]:
              - text: 警告
              - generic [ref=e372]: "1"
            - button "提示 0" [ref=e373] [cursor=pointer]:
              - text: 提示
              - generic [ref=e374]: "0"
        - list [ref=e375]:
          - listitem [ref=e376]:
            - generic [ref=e377]:
              - generic [ref=e378]: 警告
              - generic [ref=e379]: 交易撮合
              - time [ref=e380]: 10:12:03
            - paragraph [ref=e381]: 撮合尾部延迟超出模拟预算。
      - article [ref=e384]:
        - heading "SLA 达标率 · 多环仪表" [level=2] [ref=e386]
        - img "SLA 仪表组" [ref=e387]:
          - button "收入接入：99.98% · SLA ≥ 99.95% · 符合要求" [ref=e388] [cursor=pointer]:
            - generic: 收入接入 · 99.98% / 99.95% SLA
          - button "销售管道：97.2% · SLA ≥ 95% · 符合要求" [ref=e391] [cursor=pointer]:
            - generic: 销售管道 · 97.2% / 95% SLA
          - button "订单预订：96.5% · SLA ≥ 99% · 低于目标" [ref=e394] [cursor=pointer]:
            - generic: 订单预订 · 96.5% / 99% SLA
        - status [ref=e397]: 聚焦或选择图表标记以查看详情
      - article [ref=e400]:
        - heading "延迟百分位 · 箱线与小提琴图" [level=2] [ref=e402]
        - img "箱线图和小提琴图" [ref=e403]:
          - button "销售管道 · 第 50 百分位 19.55 · 第 90 百分位 29.00 · 第 95 百分位 49.30 · 第 99 百分位 59.94" [ref=e404] [cursor=pointer]:
            - generic: 销售管道
          - button "订单预订 · 第 50 百分位 37.55 · 第 90 百分位 47.00 · 第 95 百分位 75.30 · 第 99 百分位 85.94" [ref=e410] [cursor=pointer]:
            - generic: 订单预订
          - button "收入台账 · 第 50 百分位 55.55 · 第 90 百分位 65.00 · 第 95 百分位 101.30 · 第 99 百分位 111.94" [ref=e416] [cursor=pointer]:
            - generic: 收入台账
        - status [ref=e422]: 聚焦或选择图表标记以查看详情
      - article [ref=e425]:
        - heading "流向路径 · 桑基图" [level=2] [ref=e427]
        - img "桑基流向图" [ref=e428]:
          - 'button "收入接入 → 销售管道: 28" [ref=e429] [cursor=pointer]'
          - 'button "收入接入 → 订单预订: 58" [ref=e430] [cursor=pointer]'
          - 'button "销售管道 → 收入台账: 28" [ref=e431] [cursor=pointer]'
          - 'button "订单预订 → 收入台账: 58" [ref=e432] [cursor=pointer]'
          - generic [ref=e433]: 收入接入
          - generic [ref=e435]: 销售管道
          - generic [ref=e437]: 订单预订
          - generic [ref=e439]: 收入台账
        - status [ref=e441]: 聚焦或选择图表标记以查看详情
  - region "仪表盘会议备注" [ref=e442]:
    - region "仪表盘 Northstar 收入与成本目标 的会议备注" [ref=e443]:
      - generic [ref=e444]:
        - generic [ref=e445]:
          - heading "会议备注" [level=2] [ref=e446]
          - paragraph [ref=e447]: 记录本次复盘结论、负责人和后续行动
        - generic [ref=e448]:
          - button "新增备注" [ref=e449] [cursor=pointer]
          - button "历史记录（0）" [ref=e450] [cursor=pointer]
```

# Test source

```ts
  61  |   ]))
  62  | 
  63  |   const expectTrendPoints = async (trend: typeof chart, expected: Array<{ date: string; value: number }>) => {
  64  |     const points = trend.locator('svg circle[data-date][data-value]')
  65  |     await expect(points).toHaveCount(expected.length)
  66  |     for (const [index, point] of expected.entries()) {
  67  |       const circle = points.nth(index)
  68  |       await expect(circle).toHaveAttribute('data-date', point.date)
  69  |       const value = Number(await circle.getAttribute('data-value'))
  70  |       expect(value).toBeCloseTo(point.value, 2)
  71  |     }
  72  |   }
  73  | 
  74  |   const expectZeroDenominatorIsOmitted = async (trend: typeof chart) => {
  75  |     // The real 2026-10-01 seed observation is orders=0 and visitors=0, so it has no finite ratio.
  76  |     await expect(trend.locator('svg circle[data-date="2026-10-01"]')).toHaveCount(0)
  77  |   }
  78  | 
  79  |   const expectRatioBreakdown = async (card: typeof scorecard, numerator: RegExp, denominator: RegExp) => {
  80  |     const breakdown = card.locator('.derived-metric-ratio')
  81  |     await expect(breakdown).toContainText(numerator)
  82  |     await expect(breakdown).toContainText(denominator)
  83  |   }
  84  | 
  85  |   // The unfiltered view spans every real observation in the revenue example.
  86  |   await expectTrendPoints(conversionChart, [
  87  |     { date: '2026-10-31', value: 9.15 },
  88  |     { date: '2026-11-30', value: 10.5 },
  89  |     { date: '2026-12-10', value: 8 }
  90  |   ])
  91  |   await expectTrendPoints(chart, [
  92  |     { date: '2026-10-31', value: 91.8 },
  93  |     { date: '2026-11-30', value: 640000 / 7000 },
  94  |     { date: '2026-12-10', value: 90 }
  95  |   ])
  96  |   await expectZeroDenominatorIsOmitted(conversionChart)
  97  |   await expectZeroDenominatorIsOmitted(chart)
  98  |   await expectRatioBreakdown(scorecard, /720[\s,]?000/, /8[\s,]?000/)
  99  |   await expectRatioBreakdown(conversionCard, /8[\s,]?000/, /100[\s,]?000/)
  100 |   await expect(revenueTicker.locator('.kpi-value')).toContainText('90.00')
  101 |   await expect(conversionTicker.locator('.kpi-value')).toContainText('8.0')
  102 | 
  103 |   await page.getByTestId('derived-date-start').fill('2026-10-01')
  104 |   await page.getByTestId('derived-date-end').fill('2026-10-31')
  105 |   await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-10-01')
  106 |   await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-10-31')
  107 |   await expect(conversionCard.locator('.derived-metric-value')).toContainText('9.2')
  108 |   await expect(conversionCard.locator('.derived-metric-value')).toContainText('%')
  109 |   await expect(scorecard.locator('.derived-metric-value')).toContainText('91.80')
  110 |   await expect(scorecard.locator('.derived-metric-value')).toContainText('$')
  111 |   await expectRatioBreakdown(scorecard, /280[\s,]?000/, /3[\s,]?050/)
  112 |   await expectRatioBreakdown(conversionCard, /3[\s,]?050/, /33[\s,]?333/)
  113 |   await expect(revenueTicker.locator('.kpi-value')).toContainText('91.80')
  114 |   await expect(conversionTicker.locator('.kpi-value')).toContainText('9.2')
  115 |   await expectTrendPoints(conversionChart, [{ date: '2026-10-31', value: 9.15 }])
  116 |   await expectTrendPoints(chart, [{ date: '2026-10-31', value: 91.8 }])
  117 |   await expectZeroDenominatorIsOmitted(conversionChart)
  118 |   await expectZeroDenominatorIsOmitted(chart)
  119 | 
  120 |   await page.getByTestId('derived-date-start').fill('2026-11-30')
  121 |   await page.getByTestId('derived-date-end').fill('2026-11-30')
  122 |   await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-11-30')
  123 |   await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-11-30')
  124 |   await expect(conversionCard.locator('.derived-metric-value')).toContainText('10.5')
  125 |   await expect(conversionCard.locator('.derived-metric-value')).toContainText('%')
  126 |   await expect(scorecard.locator('.derived-metric-value')).toContainText('91.43')
  127 |   await expect(scorecard.locator('.derived-metric-value')).toContainText('$')
  128 |   await expect(conversionCard.locator('.derived-metric-change')).toHaveText('—')
  129 |   await expect(scorecard.locator('.derived-metric-change')).toHaveText('—')
  130 |   await expectRatioBreakdown(scorecard, /640[\s,]?000/, /7[\s,]?000/)
  131 |   await expectRatioBreakdown(conversionCard, /7[\s,]?000/, /66[\s,]?667/)
  132 |   await expect(revenueTicker.locator('.kpi-value')).toContainText('91.43')
  133 |   await expect(conversionTicker.locator('.kpi-value')).toContainText('10.5')
  134 |   await expectTrendPoints(conversionChart, [{ date: '2026-11-30', value: 10.5 }])
  135 |   await expectTrendPoints(chart, [{ date: '2026-11-30', value: 640000 / 7000 }])
  136 | 
  137 |   await page.getByTestId('derived-date-start').fill('2026-11-30')
  138 |   await page.getByTestId('derived-date-end').fill('2026-12-10')
  139 |   await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-11-30')
  140 |   await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-12-10')
  141 |   await expect(conversionCard.locator('.derived-metric-value')).toContainText('8')
  142 |   await expect(conversionCard.locator('.derived-metric-value')).toContainText('%')
  143 |   await expect(scorecard.locator('.derived-metric-value')).toContainText('90.00')
  144 |   await expect(scorecard.locator('.derived-metric-value')).toContainText('$')
  145 |   await expectRatioBreakdown(scorecard, /720[\s,]?000/, /8[\s,]?000/)
  146 |   await expectRatioBreakdown(conversionCard, /8[\s,]?000/, /100[\s,]?000/)
  147 |   await expect(revenueTicker.locator('.kpi-value')).toContainText('90.00')
  148 |   await expect(conversionTicker.locator('.kpi-value')).toContainText('8.0')
  149 |   await expectTrendPoints(conversionChart, [
  150 |     { date: '2026-11-30', value: 10.5 },
  151 |     { date: '2026-12-10', value: 8 }
  152 |   ])
  153 |   await expectTrendPoints(chart, [
  154 |     { date: '2026-11-30', value: 640000 / 7000 },
  155 |     { date: '2026-12-10', value: 90 }
  156 |   ])
  157 | 
  158 |   await page.getByTestId('threshold-config-toggle').click()
  159 |   await page.getByTestId('threshold-add-derived-revenue-per-order').click()
  160 |   const upperThreshold = page.getByTestId('threshold-upper-derived-revenue-per-order')
> 161 |   await upperThreshold.fill('89')
      |                        ^ Error: locator.fill: Target page, context or browser has been closed
  162 |   await expect(page.getByTestId('metric-status-derived-revenue-per-order')).toHaveText('警告')
  163 |   const annotationMetric = page.locator('.annotation-details select')
  164 |   await page.locator('.annotation-details summary').click()
  165 |   await expect(annotationMetric.locator('option[value="derived-revenue-per-order"]')).toHaveText('Revenue per order')
  166 |   await annotationMetric.selectOption('derived-revenue-per-order')
  167 | 
  168 |   await page.getByTestId('csv-scorecards-open').click()
  169 |   await page.getByTestId('derived-view-measure-derived-revenue-per-order').check()
  170 |   await page.getByTestId('dashboard-view-open').click()
  171 |   await page.getByTestId('dashboard-view-name').fill('Revenue efficiency')
  172 |   await page.getByTestId('dashboard-view-save').click()
  173 |   await expect(page.getByTestId('view-card-kpi-derived-revenue-per-order')).toBeVisible()
  174 |   await expect(page.getByTestId('view-card-kpi-derived-revenue-per-order').locator('.metric-value')).toHaveText('$90.00')
  175 |   await expect(page.getByTestId('view-card-chart-derived-revenue-per-order')).toBeVisible()
  176 | 
  177 |   await page.reload()
  178 |   await page.getByTestId('scenario-revenue-example').click()
  179 |   await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-11-30')
  180 |   await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-12-10')
  181 |   await expect(scorecard.locator('.derived-metric-value')).toContainText('90.00')
  182 |   await expect(conversionCard.locator('.derived-metric-value')).toContainText('8')
  183 |   await expectTrendPoints(conversionChart, [
  184 |     { date: '2026-11-30', value: 10.5 },
  185 |     { date: '2026-12-10', value: 8 }
  186 |   ])
  187 |   await expectTrendPoints(chart, [
  188 |     { date: '2026-11-30', value: 640000 / 7000 },
  189 |     { date: '2026-12-10', value: 90 }
  190 |   ])
  191 |   await expect(page.locator('.kpi-strip [data-testid="kpi-ticker-card"]').filter({ hasText: 'Revenue per order' })).toContainText('$')
  192 |   await page.getByTestId('csv-scorecards-open').click()
  193 |   await page.getByTestId('dashboard-view-open').click()
  194 |   await page.locator('.saved-view').filter({ hasText: 'Revenue efficiency' }).locator('.saved-view-select').click()
  195 |   await expect(page.getByTestId('view-card-kpi-derived-revenue-per-order').locator('.metric-value')).toHaveText('$90.00')
  196 |   await expect(page.getByTestId('view-card-chart-derived-revenue-per-order')).toBeVisible()
  197 | })
  198 | 
```