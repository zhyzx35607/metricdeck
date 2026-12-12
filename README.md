# MetricDeck 指标工作台

[![持续集成与 GitHub Pages](https://github.com/zhyzx35607/metricdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/zhyzx35607/metricdeck/actions/workflows/ci.yml)
[![MIT 许可证](https://img.shields.io/badge/License-MIT-cyan.svg)](./LICENSE)

MetricDeck 是一个基于 Vue 3 和 TypeScript 的经营分析看板。你可以浏览预置仪表盘，也可以导入 CSV，自行组合图表、目标和业务事件；还可以保存分析视图、导出报告，并分享只读仪表盘快照。

## 功能亮点

- **查看仪表盘**：切换预置业务看板、主题和布局，浏览关键指标与趋势，也可全屏或逐卡演示。
- **分析 CSV**：在浏览器中导入 CSV，选择日期列、指标和求和、计数或平均值等统计口径，再查看趋势、区间对比和透视表。
- **跟踪业务变化**：设置周期目标和趋势目标线，标记业务事件，并按地区、渠道等维度分析指标。
- **保存与导出**：保存分析视图和会议备注，导出 CSV 或可离线查看的 HTML 报告；主仪表盘还支持只读快照分享。

CSV 文件由浏览器读取；保存的视图和分享链接管理信息存于当前浏览器。只读分享快照保存在提供分享 API 的服务端。持有链接的人都可以查看快照，请勿分享敏感数据。

## 快速开始

需要 Node.js 22 和 npm。

```bash
git clone https://github.com/zhyzx35607/metricdeck.git
cd metricdeck
npm ci
npm run dev
```

按终端提示打开本地地址即可使用。要体验 CSV 分析，点击看板顶部的“CSV 指标分析”，导入内置样例，或下载 `public/examples/monthly-targets-sales.csv` 后再导入。

## 运行与分享

```bash
npm start
```

该命令会先构建应用，再启动带分享 API 的预览服务。开发时运行 `npm run dev` 也可使用分享功能。要让其他人打开分享链接，应用所在的服务必须能被他们访问，并提供分享 API；GitHub Pages 等纯静态托管不支持创建或读取这类链接。

### 创建只读快照

1. 在主仪表盘选好要展示的指标、日期范围和图表布局，然后点击顶部的“分享快照”。
2. 点击“创建只读链接”，再复制生成的链接并发送给接收者。接收者打开链接即可查看快照，不能修改你的仪表盘。
3. 快照保存的是创建时的仪表盘内容；之后的更改不会自动同步。要更新现有链接，点击“用当前仪表盘更新”；要保留原快照并另建链接，点击“另存为新链接”。
4. 分享结束后，在创建该链接的浏览器中打开“分享快照”并点击“撤销链接”。撤销后，链接将无法继续查看。

分享记录默认保存在运行服务的工作目录 `.metricdeck-share-data` 中，也可通过 `METRICDECK_SHARE_DATA_DIR` 指定持久化目录；创建链接的管理信息保存在创建者的浏览器中。因此，请使用原浏览器管理或撤销链接，并为服务端分享数据目录配置合适的持久化和备份。分享链接本身不限制接收者身份，任何获得链接的人都能查看快照。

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

`public/examples/` 提供可直接导入的 CSV 文件，涵盖订阅指标、月度销售目标、业务事件、移动平均和区间对比等场景。你可以在应用内下载样例，也可以直接导入该目录中的文件。

## 许可证

[MIT](./LICENSE)
