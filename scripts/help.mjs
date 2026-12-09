const commands = [
  ['npm run help', '显示本帮助与常用操作示例'],
  ['npm run dev', '启动本地开发服务'],
  ['npm run typecheck', '检查 Vue 与 TypeScript 类型'],
  ['npm run test', '运行单元与组件测试'],
  ['npm run lint', '检查源代码和测试代码风格'],
  ['npm run build', '检查类型并构建生产版本'],
  ['npm run test:e2e', '运行浏览器端到端测试'],
  ['npm run test:e2e:business-events', '验证促销标记、事件操作、仪表盘保存与离线 HTML 导出'],
  ['npm run test:e2e:dashboard-business-events', '验证主趋势图事件标注及仪表盘保存重开'],
  ['npm run test:e2e -- e2e/monthly-targets.spec.ts', '验证月度目标、筛选、保存与离线导出'],
  ['npm run smoke:metric-targets', '验证指标目标设置、进度与离线报告']
]

const commandWidth = Math.max(...commands.map(([command]) => command.length)) + 2

console.log([
  'MetricDeck 命令行帮助',
  '',
  '用法为 npm run <命令>。首次运行前执行 npm ci，再运行 npm run dev 启动网页应用。',
  '',
  '可用命令',
  ...commands.map(([command, description]) => `  ${command.padEnd(commandWidth)}${description}`),
  '',
  '浏览器测试需要可用的 Chromium，可通过 METRICDECK_CHROMIUM_PATH 指定其路径。Playwright 默认使用 5173 端口；端口占用时可在浏览器测试命令前设置 METRICDECK_TEST_PORT=41738。',
  '',
  '业务事件操作示例',
  '  启动后打开“CSV 指标分析”，导入 public/examples/business-events-sales.csv。',
  '  在趋势图中添加“三天促销”，选择日期 2026-12-03 至 2026-12-05、标记颜色、简短说明，并关联销售额。',
  '  添加“版本发布”，起止日期均选择 2026-12-08，并关联订单数。点击标记可查看说明。',
  '  事件列表支持编辑、删除、隐藏全部事件，以及按事件定位日期。',
  '  保存仪表盘后可重开，导出 HTML 可断网查看标记及说明。销售额合计应保持 15,700。',
  '  运行 npm run test:e2e:business-events 验证真实浏览器交互与离线报告。',
  '',
  '月度销售目标操作示例',
  '  在“CSV 指标分析”中导入 public/examples/monthly-targets-sales.csv，日期列选“日期”，销售额使用“求和”。',
  '  选择 2026-01 并将目标设为 4,000，实际值为 3,000，完成率为 75%，还差 1,000。',
  '  切换至 2026-02 并将目标设为 2,500，实际值为 2,000，完成率为 80%，还差 500。',
  '  筛选“华东”后，2 月实际值为 1,500。目标设为 1,000 时完成率为 150%，超出 500。',
  '  保存视图并导出 HTML，报告会保留月度目标结果、统计口径和数据截止日期。',
  '  运行 npm run test:e2e -- e2e/monthly-targets.spec.ts 验证切月、地区筛选、保存重开和断网导出。'
].join('\n'))
