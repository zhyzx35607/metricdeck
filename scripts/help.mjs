const commands = [
  ['npm run dev', '启动本地开发服务'],
  ['npm run test', '运行单元与组件测试'],
  ['npm run lint', '检查源代码和测试代码风格'],
  ['npm run build', '检查类型并构建生产版本'],
  ['npm run test:e2e', '运行浏览器端到端测试'],
  ['npm run smoke:metric-targets', '验证指标目标设置、进度与离线报告']
]

console.log([
  'MetricDeck 命令行帮助',
  '',
  '用法：npm run <命令>',
  '',
  '可用命令：',
  ...commands.map(([command, description]) => `  ${command.padEnd(34)}${description}`),
  '',
  '首次运行前请执行 npm ci。浏览器测试需要可用的 Chromium；可通过 METRICDECK_CHROMIUM_PATH 指定其路径。'
].join('\n'))
