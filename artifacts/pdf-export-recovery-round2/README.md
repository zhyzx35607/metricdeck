# PDF 下载恢复：第二轮复核证据

## 范围与结论

- 被测实现：`36aeb04e215030623c272ed5ccdd5d2f92954fc4`；比较基线：`580a4bdd0d58c3e343c70b736239d794db313c92`（本轮 `origin/main`）。
- 本次补交只归档已有成功运行的输出及同一 PDF 的独立解析、渲染结果；不改业务代码、PDF 测试、fixture、smoke 或 CI。测试自动覆盖的两张既有周期比较截图已恢复到被测提交，未夹带重生成差异。
- `TMPDIR=/tmp node scripts/smoke_pdf_export_recovery.mjs` 退出码为 0：真实首页进入工作台生成仪表盘、使用页面编辑器固定日期、选择警告提醒、打开导出弹窗并点击真实打印按钮，由 headed Chromium 原生「另存为 PDF」保存文件。`TMPDIR` 是本地对 workflow 中 `runner.temp` 的对应设置，脚本及参数不变。
- 完整 smoke 输出见 [smoke-full.txt](smoke-full.txt)，包括 stderr 的颜色环境警告；它逐字取自本次完整 E2E 日志第 309–329 行，不是重写的成功摘要。
- 工作流本地 shell 命令全部通过：39 个单测文件 / 303 个单测；21 次 Playwright 调用共 32 个测试通过，0 失败、0 跳过、0 flaky；另有 3 个独立 smoke 全部通过。逐条命令和证据定位见 [workflow-results.md](workflow-results.md)。

## 可直接访问的原始产物

所有链接均为本目录内随提交保存的文件，不依赖 `/tmp` 是否保留。

| 证据 | 文件与来源 |
| --- | --- |
| 实际原生保存的 PDF | [native-download.pdf](native-download.pdf)，从原文件复制，未重新生成或改写 |
| 点击打印前的真实页面 | [web-before-export.png](web-before-export.png)，1920 × 1080，原测试截图 |
| PDF 第一页渲染图 | [pdf-page-1.png](pdf-page-1.png)，992 × 1404，原测试以 Poppler 120 DPI 渲染 |
| PDF 第二页渲染图 | [pdf-page-2.png](pdf-page-2.png)，992 × 1404，本次由同一原始 PDF 以 Poppler 120 DPI 补充渲染 |
| PDF 第一页完整矢量 | [pdf-page-1.svg](pdf-page-1.svg)，原测试 `pdftocairo -svg` 输出，仅为便于访问增加扩展名 |
| PDF 格式、页数、摘要与逐字节复制检查 | [pdf-validation.txt](pdf-validation.txt) |
| 全部文字提取结果 | [pdf-text.txt](pdf-text.txt)，未删节的 `pdftotext` 输出 |
| 预期文字逐项核对 | [expected-text-results.txt](expected-text-results.txt)，18/18 命中 |
| Playwright 原始结果状态 | [playwright-last-run.json](playwright-last-run.json)，`passed`、空失败列表 |
| 全部证据的 SHA-256 清单 | [SHA256SUMS](SHA256SUMS) |

原文件位置为 `/tmp/metricdeck-pdf-wfj9CQ/MetricDeck · 指标工作台.pdf`。归档文件经 `cmp` 验证逐字节一致：502000 字节，`%PDF-1.4`，2 页，A4（594.96 × 841.92 pt），未加密，无 PDF JavaScript，生成器为 Skia/PDF m159，创建时间为 **2026-12-18 03:01:19 UTC**。

```text
SHA-256: 3cf844e38bc2019409876c72ba8d483604d75b467990ffef73dc8e54f64992de
```

提取文字包含标题「示例园区能源指标仪表盘」、日期 `2026-12-01 至 2026-12-08`、完整六项指标列表、`电网负载 (kW)`、`调度次数 (ops/h)`、`阈值 3850 kW`、纵轴刻度 `4178 / 3564 / 2950 / 2336 / 1722`、自填图表说明以及筛选后的两条警告文字。刻度不冒充实际采样点值；完整文字和 18 项匹配结果均保留，不能仅凭标题通过。

图表不仅有文字：测试先在实际 PDF 派生的 SVG 中匹配与页面趋势曲线相同颜色、线宽的开放矢量路径，再在实际 PDF 渲染 PNG 的曲线局部区域检查对应颜色像素。本轮结果：

```json
{"bounds":{"left":154,"top":667,"width":684,"height":192},"coloredPixels":1321,"horizontalCoverage":0.9780701754385965}
```

实际值高于既定门槛（像素数 > 50，横向覆盖 > 0.5）。已目视核对网页截图、两页 PDF 渲染图：第一页完整显示趋势曲线、两轴单位、日期、阈值线及图表说明；第二页保留警告筛选和两条提醒，非空白或仅标题报告。

## 完整差异与防绕过核对

[implementation.diff](implementation.diff) 是以下命令的完整原始输出，包含 PDF 测试、完整新增 native-pdf fixture、完整新增 smoke 和 CI 的全部差异，不是节选：

```bash
git diff --binary origin/main...36aeb04e215030623c272ed5ccdd5d2f92954fc4 -- \
  .github/workflows/ci.yml e2e/dashboard-pdf-export.spec.ts \
  e2e/fixtures/native-pdf.ts scripts/smoke_pdf_export_recovery.mjs
```

[implementation-stat.txt](implementation-stat.txt) 另列原实现相对基线的全部 7 个文件（还包括既有 README 与两张周期比较截图），避免将四文件专项差异误称为整个提交。

| 核对点 | 代码与结论 |
| --- | --- |
| 不绕过页面入口 | `e2e/dashboard-pdf-export.spec.ts:117` 起，从 `/` 进入工作台；日期经真实 JSON 编辑器应用，提醒经真实筛选按钮应用；第 165 行打开导出弹窗，第 209 行点击真实打印按钮 |
| 不伪造原生下载 | 点击前记录输出目录；native 分支只等待唯一新增、>1000 字节且连续大小稳定的 PDF，60 秒超时即失败；无写入 PDF 的代码、无下载 mock、无路由拦截、无替换 `window.print` |
| 区分原生与常规回归 | 第 213 行的 `page.pdf` 仅在 **未设置 native 输出目录**的旧常规回归分支执行；本轮 smoke 设置 `METRICDECK_PDF_NATIVE_OUTPUT`，不执行该分支 |
| 原生打印的自动化边界 | fixture 使用 headed persistent Chromium，预置 Save as PDF 目的地、A4 与输出目录，用 `--kiosk-printing` 自动确认原生打印；不是直接调用 DevTools 打印或手写替代文件 |
| 不把分析页冒充导出页 | `inspectTrendPixels` 的空白页面仅装载实际 PDF 派生的 SVG/PNG 做坐标和像素分析；真实报告已经从应用入口原生保存，没有在空白页重建报告导出 |
| 不削弱旧断言 | 原有选图、全不选禁用、日期、提醒、说明、PDF 头与大小、Poppler 解析及矢量曲线断言均保留；新增原生保存、截图、像素和运行时错误断言；未加 skip、放宽超时逃避失败或修改预期为假数据 |
| CI 不放水 | 保留 `npm run test:e2e -- e2e/dashboard-pdf-export.spec.ts`；另加原生 smoke、Xvfb/xauth 与 `if: always()` 证据上传；无 `continue-on-error`、`|| true` 或删减既有测试 |
| 错误不被吞掉 | fixture 监控 console.error、pageerror、HTTP 5xx、page crash 与意外 context close；本轮为零。smoke 对子进程退出码严格断言并清理自启进程 |

## Chromium 崩溃：已区分两种情况

历史启动失败的 `SingletonSocket` 路径过长 / SIGTRAP **在本次成功实跑中没有复现**。历史记录是 2026-12-18 02:15:21 UTC 的 `process_singleton_posix.cc:315`：109 字节 socket 路径超过本机 `sockaddr_un.sun_path[108]` 的容量，发生于 `launchPersistentContext`，不是图表或下载逻辑。当前被测 fixture 第 41 行已将浏览器 `TMPDIR` 设为 `.`，smoke 又在隔离证据目录中启动，从而缩短 socket 路径。

但本轮仍留下一个 **非致命 DumpWithoutCrashing 诊断**，不能宣称「Chromium 没有产生任何 dump」：2026-12-18 03:00:17.372 UTC，X11 光标加载的 `x11_cursor_loader.cc:128` 触发 `abspath.IsAbsolute()` 断言。约 62 秒后同一轮原生 PDF 成功保存，页面无 crash、上下文无意外关闭。白名单字段、安全检查方法、历史摘录来源与限制均见 [crash-diagnostics.txt](crash-diagnostics.txt)。没有提交原始 dump、浏览器 profile 或环境变量；历史临时错误文件已不在磁盘，不冒充本轮新采集日志，也不为复核制造额外失败。

## 运行边界、安全与复核

- [ci-e2e-full.txt](ci-e2e-full.txt) 保存 24 个 E2E/smoke 命令的完整 stdout/stderr；该部分按 workflow 中顺序执行。[ci-preflight-full.txt](ci-preflight-full.txt) 保存随后独立运行的依赖、单测、lint、构建、系统及浏览器安装命令（03:08:57–03:11:29 UTC）。没有宣称全部命令严格按整个 workflow 的总顺序重跑。
- Node 22.23.1，npm 10.9.8，Playwright 1.65.1，Chrome for Testing 159.0.8154.6，Poppler 24.02.0。Actions checkout/setup/upload 与 Pages 部署不是本地 shell 命令；未冒充本地执行，Pages 本就仅适用 main push。
- 全绿不等于没有既有警告：`npm ci` 仍报告 **13 个依赖漏洞（10 moderate、3 critical）**；build 有 >500 kB chunk 提示；Playwright 有 NO_COLOR/FORCE_COLOR 提示。原始日志完整保留，本轮未为消除警告改依赖或屏蔽测试。
- [secret-checks.txt](secret-checks.txt) 记录 `git diff --check`、Gitleaks 证据目录扫描、完整待交付基线差异扫描及人工脱敏核对。仅保留合成样例报告、运行输出与安全白名单诊断，不归档环境、profile、原始 minidump、凭据或用户真实数据。
- 可在本目录运行 `sha256sum -c SHA256SUMS` 检查产物完整性；需要重新实跑时按 [workflow-results.md](workflow-results.md) 的原始命令执行。本次证据提交不改变被测实现，因此不为重复生成证据增加代码改动。
