# MetricDeck

MetricDeck 是一个轻量级 Vue 3 与 TypeScript 数据仪表盘工作台，面向运营看板、指标分析和大屏展示。图表使用原生 SVG 绘制，支持多套行业样例、可编辑仪表盘布局、CSV 分析和离线导出。

[![持续集成与 GitHub Pages](https://github.com/zhyzx35607/metricdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/zhyzx35607/metricdeck/actions/workflows/ci.yml)
[![MIT 许可证](https://img.shields.io/badge/License-MIT-cyan.svg)](./LICENSE)

## 功能亮点

- 多套运营、算力、供应链、金融和收入样例仪表盘，可切换主题与大屏缩放模式。
- 原生 SVG 图表、指标卡片、阈值告警、实时遥测模拟和可编辑布局。
- 从 CSV 创建指标记分卡、比较日期区间、分析维度变化并保存仪表盘视图。
- 为指标分别设置本周或本月目标，选择“越高越好”或“越低越好”，在详情和仪表盘卡片查看当前值、目标及差距。
- 收入增长与单位成本降低样例，目标数据保存在当前浏览器中。
- 导出独立 HTML、SVG 或 PNG。HTML 快照包含导出时的实际指标值和目标说明，可离线打开。

## 安装与运行

需要 Node.js 22。

```bash
npm ci
npm run dev
```

在终端显示的本地地址打开仪表盘。选择顶部的“收入与成本目标”样例，使用收入或单位成本指标卡片上的“设置目标”打开设置面板。例如，可为收入设置本月 900,000 美元目标，并为每单成本设置本周 11 美元目标及“越低越好”方向。保存后切换周期，周目标和月目标会分别保留。

收入样例使用季度累计观测，目标进度会按周或月周期换算为该周期的收入增量；每单成本则直接使用当前观测值。降低型目标以剩余降低差距呈现。

在“Edit layout”中把任一图表位置切换为“目标进度”，即可在仪表盘中查看已保存目标。打开 Live Studio 后可导出包含当前仪表盘和导出时目标数据的独立 HTML。

## 样例与验证

收入和成本样例位于“收入与成本目标”场景。收入指标展示累计收入观测，单位成本指标展示下降中的每单成本观测。目标百分比仅用于有意义的增长目标，降低型目标和零目标以明确的差距说明呈现。

使用真实浏览器验证保存、周期切换、刷新、仪表盘卡片与 HTML 导出：

```bash
node scripts/smoke-metric-goals.mjs
```

项目检查命令如下：

```bash
npm test
npm run lint
npm run build
```

## 目录结构

```text
src/
├── components/charts/       指标卡片和 SVG 图表
├── features/metric-goals/   指标目标计算、存储与界面
├── features/csv-scorecards/ CSV 记分卡与样例导入
├── features/dashboard-views/仪表盘视图、分享和 HTML 导出
├── data/presets.ts          行业样例数据
├── types/dashboard.ts       仪表盘数据类型
└── utils/snapshot.ts        SVG、HTML 和 PNG 快照导出
```

## 许可证

本项目使用 [MIT 许可证](./LICENSE)。
