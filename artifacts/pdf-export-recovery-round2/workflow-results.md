# 本地 workflow 命令与完整结果

被测 SHA：`36aeb04e215030623c272ed5ccdd5d2f92954fc4`。
仓库本轮只有 `.github/workflows/ci.yml`。以下为该文件的原始 shell 命令；各条成功退出，没有跳过或容错包装。

## SHA 校验与 preflight

PR_HEAD_SHA 与 EXPECTED_SHA 均取被测 SHA。完整输出见 `ci-preflight-full.txt`，以下两个多行块也按 workflow 执行并显示 PASS：

```bash
set -euo pipefail
if [[ ! "$PR_HEAD_SHA" =~ ^[0-9a-f]{40}$ ]]; then
  echo "::error::Pull request head SHA is missing or invalid"
  exit 1
fi
```

```bash
set -euo pipefail
actual_sha="$(git rev-parse HEAD)"
if [[ "$actual_sha" != "$EXPECTED_SHA" ]]; then
  echo "::error::Expected checkout $EXPECTED_SHA, got $actual_sha"
  exit 1
fi
```

| 原始命令 | 结果 | `ci-preflight-full.txt` 定位 |
| --- | --- | --- |
| `npm ci` | PASS；13 个既有依赖漏洞提示未隐藏 | 第 16 行 |
| `npm test` | PASS，39 files / 303 tests | 第 31 行 |
| `npm run lint` | PASS | 第 112 行 |
| `npm run build` | PASS，含 vue-tsc；>500 kB chunk 警告未隐藏 | 第 118 行 |
| `sudo apt-get update` | PASS | 第 138 行 |
| `sudo apt-get install -y poppler-utils xvfb xauth` | PASS | 第 146 行 |
| `npx playwright install --with-deps chromium` | PASS | 第 224 行 |

日志起止为 2026-12-18 03:08:57–03:11:29 UTC，第 339 行记录整段 exit 0。上述 preflight 在 E2E 段之后独立执行，不伪称整个 workflow 严格顺序执行。

## E2E 与 smoke

以下 24 条按 workflow 中的相对顺序运行，整段 shell exit 0；完整 stdout/stderr 为 `ci-e2e-full.txt`。行号指该文件中的输出起点，输出没有为精简而删节。

| # | workflow 原始命令 | 结果 | 日志起始行 |
| --- | --- | --- | --- |
| 1 | `node scripts/smoke_shareable_dashboard_view.mjs` | PASS | 1 |
| 2 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/dashboard-local-snapshot.spec.ts --workers=1` | 1 passed | 7 |
| 3 | `node scripts/smoke_dashboard_snapshot.mjs` | PASS | 20 |
| 4 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/dashboard-chart-image-export.spec.ts` | 1 passed | 26 |
| 5 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/dashboard-display-mode.spec.ts` | 1 passed | 40 |
| 6 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/dashboard-filter-presets.spec.ts` | 1 passed | 54 |
| 7 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/indexed-trends.spec.ts` | 1 passed | 68 |
| 8 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/dashboard-present-mode.spec.ts` | 2 passed | 82 |
| 9 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/dashboard-notes.spec.ts` | 1 passed | 99 |
| 10 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/dashboard-comparison.spec.ts` | 1 passed | 113 |
| 11 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/period-comparison.spec.ts` | 4 passed | 127 |
| 12 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/metric-detail-period-comparison.spec.ts` | 1 passed | 153 |
| 13 | `npm run test:e2e:business-events` | 1 passed | 167 |
| 14 | `npm run test:e2e:dashboard-business-events` | 1 passed | 181 |
| 15 | `npm run test:e2e -- e2e/metric-alerts.spec.ts --workers=1` | 4 passed | 195 |
| 16 | `node scripts/smoke_dashboard_threshold_highlights.mjs` | PASS | 211 |
| 17 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/chart-goal-lines.spec.ts e2e/csv-metric-targets.spec.ts --workers=1` | 3 passed | 214 |
| 18 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/metric-goals.spec.ts` | 1 passed | 230 |
| 19 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/dashboard-csv-export.spec.ts --workers=1` | 2 passed | 244 |
| 20 | `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/filtered-csv.spec.ts` | 2 passed | 259 |
| 21 | `npm run test:e2e -- e2e/formula-builder.spec.ts` | 1 passed | 276 |
| 22 | `npm run test:e2e -- e2e/dashboard-pdf-export.spec.ts` | 1 passed (47.0s)，保留原常规回归 | 290 |
| 23 | `node scripts/smoke_pdf_export_recovery.mjs` | 1 passed (1.3m)，真实原生保存和像素校验通过 | 309 |
| 24 | `npm run test:e2e -- e2e/dashboard-share-snapshot.spec.ts` | 1 passed (43.1s) | 331 |

第 23 条使用本地 `TMPDIR=/tmp` 对应 workflow 的 `TMPDIR: ${{ runner.temp }}`，完整命令为 `TMPDIR=/tmp node scripts/smoke_pdf_export_recovery.mjs`。它启动 headed Chromium 与自动 Xvfb，而非仅跑常规 headless `page.pdf`。

总计 21 次 Playwright 调用、32 个测试通过（包括 native smoke 内的 1 个），3 次独立 smoke 通过；没有失败、跳过或 flaky 摘要。Vite 退出码 143 为 smoke 清理服务器时主动 SIGTERM，不是测试失败。CI 的 actions/checkout、setup-node、上传 artifact 与仅 main push 生效的 Pages 部署没有可本地原样执行的 `run` 命令，不将它们冒充本地运行或声称远端 Actions 已绿。
