# 主看板 PDF 导出验证证据

## 第二轮：修复报告自身的布局边界（2026-12-17）

本轮从 PR #64 的 `ba6797de228cf52ca0e298c05972494a94291426` 继续修复。下面的历史记录来自第一轮，不能作为本轮新提交的官方检查结论。

### 实现根因与修复

`src/App.vue` 的 `openPdfExport()` 克隆看板图表 HTML 时保留了趋势卡片的布局类和 Vue scoped 属性。看板的趋势容器使用 `height: 100%`，面板通过 flex 填满固定高度卡片；PDF 报告则需要由内容决定高度。直接复用看板布局，会使报告依赖看板的 `flex-basis`：旧值 `flex: 1 1 0` 可把面板压至 `clientHeight = 0`，从而裁掉 SVG 折线。第一轮沿用了主分支的 `flex-basis: auto` 修复，但报告仍未拥有独立的布局边界。

本轮在 `DashboardPdfExport.vue` 的 `.report-chart-content` 内显式将趋势容器设为 `height: auto`，将趋势面板设为 `flex: none; height: auto`。规则同时作用于预览和打印，不影响原看板，也不依赖打印延时、截图替代或绕过真实入口。保留原看板的 `flex: 1 1 auto` 和原有 PDF 用例的全部断言。

### 本轮红绿回归

新增一个独立 Chromium 用例，用 CSS 重现零基准 flex 布局，通过真实“导出 PDF 报告”按钮生成报告，分别断言屏幕和打印媒体下的趋势面板 `clientHeight > 100`，且趋势路径位于可见区域。

```bash
npm run test:e2e -- e2e/dashboard-pdf-export.spec.ts --grep '报告采用内容高度'
```

| 状态 | 实际结果 |
| --- | --- |
| 未修复报告布局 | `1 failed`；高度断言期望 `> 100`，实际为 `0`；32.3 秒，非全局测试超时 |
| 修复报告布局后 | `1 passed`；预览与打印媒体的高度、路径可见性断言全部通过；用例 35.7 秒，总计 50.5 秒 |

完整业务用例仍验证工作台创建、固定日期范围、提醒筛选、图表勾选、说明、真实打印事件，以及 PDF 文件头、页数、中文内容、趋势线矢量笔画和浏览器零错误。新增回归不替代或放宽这些检查。

## 第一轮调查记录

### 调查范围

本轮任务对应 issue #63。起点为 `main` 的完整提交 `580a4bdd0d58c3e343c70b736239d794db313c92`，该版本已包含 PR #62 的布局修复，且已有成功的官方运行。本轮补充真实打印按钮验证、浏览器错误检查和生产构建烟测入口。[任务](https://github.com/zhyzx35607/metricdeck/issues/63) · [PR #62](https://github.com/zhyzx35607/metricdeck/pull/62)

### 历史官方运行

以下时间均为 UTC。作业页面 `check-step` 元素提供完整提交对应的日志路径、步骤结论和起止时间。

| 版本 | 完整提交 SHA | 官方运行与作业 | PDF 步骤结论 | PDF 步骤时间 |
| --- | --- | --- | --- | --- |
| PR #62 第一版 | `d27eb4783b06343b3ae16bf4148f2e5723743333` | [运行 50135866180](https://github.com/zhyzx35607/metricdeck/actions/runs/50135866180) · [作业 154595107681](https://github.com/zhyzx35607/metricdeck/actions/runs/50135866180/job/154595107681) | `failure` | 2026-12-17 19:18:20–19:18:27 |
| PR #62 第二版 | `6602933c1d7d7e81372b83daf3c5e9db6678b525` | [运行 50148635694](https://github.com/zhyzx35607/metricdeck/actions/runs/50148635694) · [作业 154639985954](https://github.com/zhyzx35607/metricdeck/actions/runs/50148635694/job/154639985954) | `success` | 2026-12-17 20:22:56–20:23:03 |
| 已合并的起点 `main` | `580a4bdd0d58c3e343c70b736239d794db313c92` | [运行 50149515747](https://github.com/zhyzx35607/metricdeck/actions/runs/50149515747) · [作业 154643083158](https://github.com/zhyzx35607/metricdeck/actions/runs/50149515747/job/154643083158) | `success` | 2026-12-17 20:27:40–20:27:50 |

第一版失败作业的第 1–33 步均成功，包含依赖安装、单元测试、lint、构建和 Chromium/PDF 工具准备。第 34 步 `Verify dashboard PDF export in Chromium` 失败，后续只读分享验证跳过。公开页面的失败注解为 `Process completed with exit code 1.`。该页实际步骤元数据摘录如下。[失败作业](https://github.com/zhyzx35607/metricdeck/actions/runs/50135866180/job/154595107681)

```text
data-name="Verify dashboard PDF export in Chromium"
data-number="34"
data-conclusion="failure"
data-started-at="2026-12-17T19:18:20Z"
data-completed-at="2026-12-17T19:18:27Z"
data-log-url="/zhyzx35607/metricdeck/commit/d27eb4783b06343b3ae16bf4148f2e5723743333/checks/154595107681/logs/34"
```

公开页面要求登录后查看日志，匿名请求该步骤日志返回 HTTP 404，因此历史官方运行中的首个失败断言和调用栈仍未知。公开工件中只有较早的显示模式与索引趋势结果，缺少 PDF 步骤专属工件。[失败作业](https://github.com/zhyzx35607/metricdeck/actions/runs/50135866180/job/154595107681)

第二版运行整体为 `Success`，PDF 步骤与后续分享验证均成功。起点 `main` 的运行整体也为 `Success`，其中 `test-and-build` 和 `deploy-pages` 两个作业均成功。[PR 第二版运行](https://github.com/zhyzx35607/metricdeck/actions/runs/50148635694) · [起点 main 运行](https://github.com/zhyzx35607/metricdeck/actions/runs/50149515747)

### 已核实的历史修复

第二版提交的父提交为 `d27eb4783b06343b3ae16bf4148f2e5723743333`。两版本完整差异仅涉及下面两处，共两个文件、两行增加和一行删除。可使用本地 Git 对象复核。

```bash
git diff d27eb4783b06343b3ae16bf4148f2e5723743333 6602933c1d7d7e81372b83daf3c5e9db6678b525
```

```diff
diff --git a/e2e/dashboard-pdf-export.spec.ts b/e2e/dashboard-pdf-export.spec.ts
@@
   await expect(reportTrendPath).toHaveAttribute('d', /[CL].*[CL].*[CL]/)
+  await expect(reportTrendPath).toBeInViewport()
diff --git a/src/App.vue b/src/App.vue
@@
 .trend-chart-drilldown-layout :deep(.trend-panel) {
-  flex: 1 1 0;
+  flex: 1 1 auto;
   height: auto;
   min-height: 0;
 }
```

布局修复将趋势面板的 `flex-basis` 从 `0` 调整为 `auto`，测试同时增加趋势路径位于视口中的断言。官方 CI 在该提交恢复成功，随后合并进入本轮起点 `main`。这些记录确认历史布局改动和红绿运行的对应关系，具体首失败断言仍以可取得的历史日志为准。

### 本地真实布局对照

本轮以同一份生产构建、同一组业务操作和历史 PDF 内容断言顺序运行两个 Chromium 用例，只覆盖趋势面板的 `flex-basis`。这不是对历史官方日志的推测，而是本地独立复现。

| 度量 | 旧布局 `flex: 1 1 0` | 已修复布局 `flex: 1 1 auto` |
| --- | --- | --- |
| 报告预览面板高度 | 2 px | 454.34375 px |
| 报告预览面板 `clientHeight` | 0 px | 452 px |
| 趋势路径可见比例 | 0 | 1 |
| 打印媒体下的面板高度 | 2 px | 449.765625 px |
| PDF 页数 | 1 | 2 |
| PDF 字节数 | 477838 | 674735 |
| 中文内容验证 | 成功 | 成功 |
| 趋势线矢量笔画 | 缺失 | 存在 |
| 用例结果 | 失败 | 成功 |

旧布局仍能生成带中文的非空 PDF，但趋势面板被压缩为零内容高度，折线被滚动容器裁剪；仅检查 PDF 文件存在或包含文字不足以发现问题。旧布局的本地首个失败断言为 `expect(vectorStrokeFound).toBe(true)`，实际值为 `false`。修复布局通过相同断言。第一轮仅保留了已合并的应用布局修复；第二轮进一步修复报告自己的布局边界，见本文开头。

### 第一轮验证范围

`e2e/dashboard-pdf-export.spec.ts` 保留既有业务流程和 PDF 内容断言，增加真实“打印 / 另存为 PDF”按钮点击与 `beforeprint` 事件断言，并记录浏览器 `console.error`、未捕获异常和 HTTP 5xx。用例继续验证 PDF 文件头、非空内容、页数、中文标题、日期、提醒筛选内容、图表说明和折线矢量笔画。

`scripts/smoke_dashboard_pdf_export.mjs` 检查 Poppler 工具，使用独立本地端口启动 Vite preview，复用同一 PDF 浏览器用例，并保留 PDF 与 Playwright JSON 结果。运行命令如下。

```bash
npm run build
node scripts/smoke_dashboard_pdf_export.mjs
```

原官方工作流继续通过 `npm run test:e2e -- e2e/dashboard-pdf-export.spec.ts` 验证 PDF。工作流对 PR 显式检出完整 head SHA，并校验实际 checkout 的 SHA。原有单元测试、lint、构建和其他浏览器验证继续作为官方门禁。

### 第一轮结果的核验

本轮本地已通过 303 项单元测试、lint 和生产构建。最终 PDF 烟测结果、完整新 head SHA、对应官方 run URL、各检查结论与结束时间统一记录在 PR 描述或评论和交付总结中。

复核时先将 PR 当前完整 head SHA 与运行实际检出的完整 SHA 对齐，再逐项确认全部官方检查已结束且成功。PDF 步骤应包含真实打印按钮触发、中文 PDF 内容和矢量图形验证，生产烟测应给出 PDF 页数、字节数和浏览器错误计数。
