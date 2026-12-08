const commands = [
  ['npm run dev', '启动本地开发服务'],
  ['npm run typecheck', '检查 Vue 与 TypeScript 类型'],
  ['npm run test', '运行单元与组件测试'],
  ['npm run lint', '检查源代码和测试代码风格'],
  ['npm run build', '检查类型并构建生产版本'],
  ['npm run test:e2e', '运行浏览器端到端测试'],
  ['npm run smoke:metric-targets', '验证指标目标设置、进度与离线报告']
]

console.log([
  'MetricDeck 命令行帮助',
  '',
  '用法为 npm run <命令>。',
  '',
  '可用命令',
  ...commands.map(([command, description]) => `  ${command.padEnd(34)}${description}`),
  '',
  '首次运行前请执行 npm ci。浏览器测试需要可用的 Chromium，可通过 METRICDECK_CHROMIUM_PATH 指定其路径。',
  '',
  '业务事件操作示例',
  '  启动后打开“CSV 指标分析”，导入 public/examples/business-events-sales.csv。',
  '  在趋势图中添加“三天促销”，日期选择 2026-12-03 至 2026-12-05，并关联销售额。',
  '  添加“版本发布”，起止日期均选择 2026-12-08。事件支持编辑、删除、隐藏和日期定位。',
  '  保存仪表盘后可重开，导出 HTML 可断网查看标记及说明。销售额合计应保持 15,700。',
  '  运行 npm run test:e2e -- e2e/business-events.spec.ts 验证真实浏览器交互与离线报告。'
].join('\n'))
