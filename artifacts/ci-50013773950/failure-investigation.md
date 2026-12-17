# CI 周期比较失败调查

- 运行：`50013773950`
- 失败提交：`4f6f508da6d37eb48ec9b3923f0ca21bc5ee2a52`
- 失败作业：`test-and-build`
- 失败步骤：`验证指标详情自选周期比较`
- 步骤时间：`2026-12-17 08:50:23Z` 至 `2026-12-17 08:50:25Z`
- 首个失败断言：`e2e/metric-detail-period-comparison.spec.ts` 原第 53 行，`getByTestId('comparison-status')` 期望“本期暂无数据，无法计算变化比例。”。该选择器实际匹配 6 个状态提示，触发 Playwright strict mode violation。
- 复现条件：固定 `revenue-example` 样例；详情本期设为 `2026-04-01` 至 `2026-04-02`（无观测），上期为 `2026-02-01` 至 `2026-02-03`（有观测）；仪表盘周期对比同时渲染多个 `comparison-status`，导致页面级定位不唯一。
- 本地原始失败复现：`metric-detail-period-comparison.before.log`。它在失败修复前由 CI 的原始 E2E 命令运行得到。
- 修复后浏览器验证：`local-metric-detail-period-comparison.log`；成功截图为 `metric-detail-period-comparison-values.png` 和 `metric-detail-period-comparison-no-data.png`。

## 官方日志访问情况

运行及失败作业元数据如上。当前执行环境的 `gh auth status` 显示未登录；官方 Actions 日志端点不可匿名读取（先前返回 `403 Must have admin rights to Repository`）。本轮重试时 GitHub REST API 也因共享出口 IP 的匿名 API 限流返回 `403`。因此本目录不伪装本地复现为官方原始日志；原始官方日志仍需具有仓库权限的 GitHub 身份获取。

## 根因与修复

周期比较功能正确：仪表盘按多个指标显示状态，指标详情面板也显示自己的状态。详情测试使用了跨整个页面的重复 `comparison-status` 标识，唯一性假设不成立。修复将这条已有断言限定到 `metric-comparison-panel`，保留断言语义和全部原有断言；未改工作流或指标计算实现。
