# MetricDeck 指标工作台

[![持续集成与 GitHub Pages](https://github.com/zhyzx35607/metricdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/zhyzx35607/metricdeck/actions/workflows/ci.yml)
[![MIT 许可证](https://img.shields.io/badge/License-MIT-cyan.svg)](./LICENSE)

MetricDeck 是一款基于 Vue 3 和 TypeScript 的轻量数据分析与仪表盘工作台。它提供可编辑的经营看板、CSV 指标分析、变化贡献拆解和本地报告导出，适合运营复盘、渠道分析和管理汇报。

## 功能亮点

- 浏览多套运营、算力、供应链、金融和收入场景，切换主题、布局和大屏缩放方式。
- 从 CSV 创建指标记分卡，选择日期列和数值指标，比较不同日期范围。
- 将求和或记录数指标的净变化拆解到地区、渠道、产品等分类，查看两期总值、正负贡献排序和类别明细，并导出 CSV。只出现在其中一期的类别也会列出；均值、比例等指标不会套用求和拆解算法。
- 为已有指标设置周目标或月目标，配置增长或降低方向，并在指标详情和看板卡片查看进度。
- 使用公式创建派生指标，配置阈值告警、注释和可保存的仪表盘视图。
- 导出独立 HTML、SVG 或 PNG。HTML 报告包含导出时的指标快照，可离线查看。

CSV 文件在浏览器中读取和分析。安装依赖、启动本地开发服务即可开始使用。

## 安装与运行

需要 Node.js 22。

```bash
npm ci
npm run dev
```

打开终端显示的本地地址。进入顶部的 CSV 分析入口并导入文件，选择日期列和数值指标。求和指标可从对应记分卡打开“拆解涨跌”；记录数指标使用“拆解记录数变化”。在拆解面板分别设置当前期与对比期的开始、结束日期，再选择地区、渠道或产品等分类字段，即可查看贡献排序和两期数值。使用“下载 CSV”导出复盘明细。

仓库自带的订阅指标 CSV 可用于快速熟悉导入流程：`public/examples/subscription-metrics.csv`。下面的渠道样例则展示了新增、消失、负贡献和净变化为零等情况。

## 渠道变化拆解样例

将下方内容保存为 `渠道变化.csv`，然后在 CSV 分析中导入。仓库端到端冒烟流程使用同一份样例：`e2e/fixtures/channel-contributions.csv`。

```csv
date,channel,region,revenue
2026-01-01,搜索,华东,500
2026-01-01,社交,华南,300
2026-01-01,线下,华北,200
2026-02-01,搜索,华东,800
2026-02-01,社交,华南,120
2026-02-01,合作,华东,480
```

按以下步骤完成一次业务复盘：

1. 打开 CSV 分析，导入 `渠道变化.csv`，将 `date` 设为日期列，勾选 `revenue` 指标并使用求和方式。
2. 在 `revenue` 记分卡点击“拆解涨跌”，将当前期间的开始和结束日期都设为 2026-02-01，将对比期间的开始和结束日期都设为 2026-01-01，再选择 `channel` 分类字段。
3. 先按 `channel` 查看：对比期总额为 1,000，当前期总额为 1,400，净变化为 +400。贡献明细应为合作 +480、搜索 +300、社交 -180、线下 -200，四项相加为 +400。
4. 点击“下载 CSV”，核对导出文件中的分类、两期数值和贡献与页面一致。
5. 将分类字段切换为 `region`，应看到华东 +780、华南 -180、华北 -200，三项相加仍为 +400；再切回 `channel`。
6. 点击记分卡上方的“拆解记录数变化”入口（拆解面板打开时入口仍可见），将两期日期范围设为同上并选择 `channel`。两期总记录数都是 3，净变化为 0；仍应看到合作新增 1 条、线下减少 1 条，搜索和社交各自持平。这能帮助发现总量不变时渠道结构发生的变化。

空缺的一期会按 0 参与分类变化计算，因此样例中的“合作”和“线下”会分别显示为新增和消失类别。将指标算法切换为均值或比例时，界面会说明暂不支持变化贡献拆解；不要把它们当作求和指标解读。

## 开发与验证

运行项目检查：

```bash
npm test
npm run lint
npm run build
```

运行真实 Chromium 浏览器端到端流程（包含 CSV 导入、页面交互和报告下载）：

```bash
npm run test:e2e
```

Playwright 会自动启动本地 Vite 服务。若环境没有默认 Chromium，可通过 `METRICDECK_CHROMIUM_PATH` 指定浏览器可执行文件。GitHub Actions 使用 Node.js 22，并执行 `npm ci`、`npm test`、`npm run lint` 和 `npm run build`。

## 项目结构

```text
src/
├── components/charts/               指标卡片和 SVG 图表
├── features/change-contributions/   分类变化贡献分析
├── features/csv-scorecards/         CSV 记分卡与数据读取
├── features/dashboard-views/        仪表盘视图、分享和 HTML 导出
├── features/metric-goals/           指标目标计算、存储与界面
├── data/presets.ts                  行业场景样例数据
├── types/dashboard.ts               仪表盘数据类型
└── utils/snapshot.ts                SVG、HTML 和 PNG 快照导出
```

## 许可证

本项目使用 [MIT 许可证](./LICENSE)。
