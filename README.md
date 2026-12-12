# MetricDeck 指标工作台

[![持续集成与 GitHub Pages](https://github.com/zhyzx35607/metricdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/zhyzx35607/metricdeck/actions/workflows/ci.yml)
[![MIT 许可证](https://img.shields.io/badge/License-MIT-cyan.svg)](./LICENSE)

MetricDeck 是一个基于 Vue 3 和 TypeScript 的经营指标看板。它提供可交互的示例仪表盘，也能将 CSV 表格转成趋势图、记分卡和复盘视图，适用于日常运营分析与会议汇报。

## 功能亮点

- **快速浏览**：切换预置业务仪表盘、主题和布局，查看关键指标与趋势，并以全屏或逐卡模式演示。
- **分析 CSV**：在浏览器中导入 CSV，自选日期列、指标及求和/计数/均值口径，查看趋势、日期区间对比和透视表。
- **追踪目标与变化**：设置周期目标或趋势目标线，标记业务事件，并按地区、渠道等维度拆解指标变化。
- **保存与分享**：保存分析视图和会议备注、导出 CSV 或离线 HTML 报告，也可创建只读仪表盘快照链接。

CSV 文件由浏览器读取；看板配置和已保存的视图存于当前浏览器。只读分享链接需要可写入分享记录的服务，纯静态托管不提供该 API。

## 快速开始

需要 Node.js 22 和 npm。

```bash
git clone https://github.com/zhyzx35607/metricdeck.git
cd metricdeck
npm ci
npm run dev
```

按终端提示打开本地地址即可使用。要体验 CSV 分析，可点击看板顶部的“CSV 指标分析”，导入内置样例，或先下载 `public/examples/monthly-targets-sales.csv` 再导入。

## 生产预览与分享

```bash
npm start
```

该命令会先构建应用，再启动本地生产预览服务。需要创建和访问只读分享链接时，请使用此服务；GitHub Pages 等纯静态托管可浏览应用，但不包含分享 API。

## 常用命令

```bash
npm run help        # 查看命令与操作示例
npm run typecheck   # Vue 与 TypeScript 类型检查
npm test            # 单元和组件测试
npm run lint        # ESLint 检查
npm run build       # 类型检查并构建生产版本
npm run test:e2e    # Playwright 浏览器端到端测试
```

## 示例数据

`public/examples/` 提供可直接导入的 CSV 文件，包括订阅指标、月度销售目标、业务事件、移动平均和区间对比等场景。可以从应用内下载样例，也可以直接导入该目录中的文件。

## 许可证

[MIT](./LICENSE)
