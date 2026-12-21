# 周期比较 Round 3 复验证据

本目录保存 2026-12-21 在当前提交上的真实 Chromium 复验结果。应用先执行
`npm run build`，再由独立脚本启动 Vite preview；浏览器时钟固定为
`2026-12-14T12:00:00Z`。本轮没有修改指标计算、页面刷新逻辑、现有断言、检查范围或工作流。

## 三个烟测的实际差异

| 脚本 | 实际覆盖 | 产物/限制 |
| --- | --- | --- |
| `scripts/smoke_dashboard_period_comparison.mjs` | 主仪表盘周期比较的宽覆盖：收入、订单、均值、累计增量、派生趋势、日期双向联动、手动上期、恢复自动上期、跨月、切换场景、零基数、单侧无数据和两侧无数据，以及原有 KPI/趋势 | 只检查页面和浏览器运行错误，输出主仪表盘数值/无数据截图；不下载周期比较 CSV。通过 `npm run smoke:dashboard-period-compare` 的第一段调用，但 `.github/workflows/ci.yml` 不直接调用它。 |
| `scripts/smoke_metric_period_compare.mjs` | CI 直接调用的窄而高信号路径：收入行累计周期计算；先选择 `2026-11-01..30`，再改为 `2026-12-01..14` 并验证数值刷新、自动对照期刷新；零基数、无观测与数值零的区分、本期无数据、关闭面板后单周期筛选联动 | 真实下载并逐项断言 5 个 CSV，保存 5 张截图、人工核算和完整 `browser.log`。CI 命令为：
  `TMPDIR=${runner.temp} METRICDECK_SMOKE_ARTIFACT_DIR=${runner.temp}/metricdeck-period-comparison node scripts/smoke_metric_period_compare.mjs`。 |
| `scripts/smoke_dashboard_period_compare.mjs` | 指标详情对比面板的分享链接：复制本期/对照期、在全新浏览器上下文恢复日期和数值 | 只检查页面恢复、复制链接和浏览器错误，不下载周期比较 CSV；通过 `npm run smoke:dashboard-period-compare` 的第二段调用，但 `.github/workflows/ci.yml` 不直接调用它。 |

因此，主仪表盘宽覆盖、CI 的 CSV/下载路径和指标详情分享恢复是三个互补范围，不能把任一脚本的通过结果描述成另外两个脚本的覆盖。

## 原失败与同条件复现

- 原 CI 运行 `50013773950` 的首个有效异常见 [`../ci-50013773950/failure-investigation.md`](../ci-50013773950/failure-investigation.md)：`e2e/metric-detail-period-comparison.spec.ts` 原第 53 行的 `getByTestId('comparison-status')` 匹配 6 个节点，触发 Playwright strict mode violation。
- 同条件本地复现保存在 `metric-detail-period-comparison.before.log`（修复前）；修复后同命令日志为 `local-metric-detail-period-comparison.log`。当前断言限定在 `metric-comparison-panel` 内，原有断言语义和工作流均未改变。
- 这不是计算错误，也不是页面刷新未完成：失败发生在状态提示定位唯一性检查，尚未进入数值断言。当前周期烟测仍使用 `expect(...).toHaveValue`、`expect.poll` 等条件等待，没有用固定延时替代刷新验证。
- 当前工作目录路径较长时，独立 Chromium 可能报 `SingletonSocket` 路径过长；这是本地浏览器启动环境问题，不是业务缺陷。CI 使用 `${runner.temp}` 作为 `TMPDIR` 和产物目录，Round 3 在相同短临时路径条件下成功。
- `scripts/smoke_dashboard_period_comparison.mjs` 的辅助脚本若在场景切换后期待周期恢复，失败属于该辅助脚本的场景切换恢复假设，不是 CI 直接调用的 `smoke_metric_period_compare.mjs` 失败，也没有据此扩大业务修改范围。

## 刷新、无数据与人工核算

`smoke_metric_period_compare.mjs` 先选择 `2026-11-01..30 / 2026-10-01..31`，页面显示收入
`360,000 $ / 280,000 $ / +80,000 $ / +28.57%`；随后再次改为
`2026-12-01..14 / 2026-11-17..30`，页面刷新为
`80,000 $ / 360,000 $ / −280,000 $ / −77.78%`，同时本期和对照期日期输入均按条件断言更新。

无数据行为也按实际页面和 CSV 核对：

- **一侧无数据**：本期 `2026-12-15..16` 无观测、对照期 `2026-12-13..14` 为 `80,000`；页面为“暂无数据 / 80,000 $ / — / —”，CSV 为“无数据 / 80000 / 不可比较 / 不可比较”。另验证 `2026-10-02` 无观测对 `2026-10-01` 数值零，页面明确区分“本期暂无数据”和 `0 $`。
- **两侧无数据**：`scripts/smoke_dashboard_period_comparison.mjs` 验证本期 `2027-02-01..28`、对照期 `2027-01-01..31` 均为“暂无数据”，差额和变化比例均为 `—`，并显示无数据原因。
- **零基数**：本期 `2026-11-01..30`、对照期 `2026-10-01` 显示 `360,000 $ / 0 $ / +360,000 $ / —`，状态为“上期数值为 0”；这是有观测的零值，不等于缺失。

`manual-calculation.md` 按累计快照 `2026-10-01=0`、`2026-10-31=280000`、
`2026-11-30=640000`、`2026-12-14=720000` 逐项列出人工预期、页面实际和 CSV 实际。页面和
对应 CSV 的周期、金额、差额、变化率/不可比较状态全部一致；下载文件为：
`revenue-november.csv`、`revenue-december.csv`、`revenue-zero-baseline.csv`、
`revenue-missing-versus-zero.csv`、`revenue-empty-current.csv`。

## 浏览器日志

`browser.log` 是成功运行的完整收集结果，包含 Vite 地址、Chromium 可执行文件和版本、Node/平台、导航、全部 HTTP response、下载路径与字节数、console/pageerror/requestfailed 监控结果及 Vite 输出。结果为 `Result: passed`；Chromium `159.0.8154.6`，5 个下载均记录路径和大小，`Browser/runtime errors: none`，没有 `console.error`、`pageerror`、HTTP 5xx 或 `requestfailed`。

