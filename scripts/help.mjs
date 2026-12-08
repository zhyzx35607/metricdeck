const commands = [
  ['npm run dev', '启动本地开发服务'],
  ['npm run typecheck', '检查 Vue 与 TypeScript 类型'],
  ['npm run test', '运行单元与组件测试'],
  ['npm run lint', '检查源代码和测试代码风格'],
  ['npm run build', '检查类型并构建生产版本'],
  ['npm run test:e2e', '运行浏览器端到端测试'],
  ['npm run smoke:metric-targets', '验证周期目标设置、进度与离线报告'],
  ['npm run test:e2e -- e2e/monthly-targets.spec.ts', '验证月度目标、筛选、保存与离线导出']
]

const commandWidth = Math.max(...commands.map(([command]) => command.length)) + 2

console.log([
  'MetricDeck 命令行帮助',
  '',
  '用法为 npm run <命令>。',
  '',
  '可用命令',
  ...commands.map(([command, description]) => `  ${command.padEnd(commandWidth)}${description}`),
  '',
  '首次运行前请执行 npm ci。浏览器测试需要可用的 Chromium，可通过 METRICDECK_CHROMIUM_PATH 指定其路径。',
  '',
  '业务事件操作示例',
  '  启动后打开“CSV 指标分析”，导入 public/examples/business-events-sales.csv。',
  '  在趋势图中添加“三天促销”，日期选择 2026-12-03 至 2026-12-05，并关联销售额。',
  '  添加“版本发布”，起止日期均选择 2026-12-08。事件支持编辑、删除、隐藏和日期定位。',
  '  保存仪表盘后可重开，导出 HTML 可断网查看标记及说明。销售额合计应保持 15,700。',
  '  运行 npm run test:e2e -- e2e/business-events.spec.ts 验证真实浏览器交互与离线报告。',
  '',
  '月度销售目标操作示例',
  '  导入 public/examples/monthly-targets-sales.csv，使用“日期”作为日期列，销售额和订单数使用求和。',
  '  日期范围覆盖 2026-01 至 2026-02 后，为 2026-01 销售额设置目标 4,000，实际 3,000，完成率 75%，还差 1,000。',
  '  切换到 2026-02 并将地区筛选设为“华东”，实际销售额为 1,500。目标设为 1,000 时完成率为 150%，超出 500。',
  '  保存仪表盘并重新打开，再导出 HTML。断网打开报告，核对求和口径、数据截止日期和目标结果。',
  '  运行 npm run test:e2e -- e2e/monthly-targets.spec.ts 验证浏览器设置目标、切月、筛选、重开与离线导出。'
].join('\n'))
