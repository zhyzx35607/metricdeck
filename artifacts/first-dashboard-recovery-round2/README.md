# 首次启动到首张指标看板：第二轮恢复记录

## 结论与边界

基线 `447f17a8a711a12aa2c338397f9cdb4370acd715` 的 `package.json` 已声明 `npm run smoke:first-dashboard`，但脚本未跟踪；在基线实际执行退出 1（`MODULE_NOT_FOUND`）。因此该缺陷可复现，本轮不是 NO_OP。实现仅补齐脚本与真实 Playwright 测试、CI 首次路径检查及文档，没有改业务计算逻辑。

## 安装、启动和真实首次交互

- 环境：Linux 6.8，Node `v22.23.1`，npm `10.9.8`；`npm ci` 成功安装 262 个包。原始输出见 `npm-ci.txt`。npm 仍报告 13 个依赖漏洞（10 moderate、3 critical）；这是依赖审计警告，不是安装失败，本轮没有无关升级依赖。
- 在基线 HEAD 上以隔离 Chromium 打开实际 Vite 首页（HTTP 200），加载仓库 CSV（HTTP 200，210 行），选择 `date`、`monthly_revenue`、求和，默认 30 天指标为 `28,393`、SVG 折线有 30 点；切为 7 天后指标为 `6,794.4`，图表有 7 个实际日期点（`2025-07-23` 至 `2025-07-29`），原始点求和为 `6,794.4`。console.error、pageerror、HTTP 5xx、外网请求均为 0。见 `baseline-browser.txt` 和两张 `baseline-*.png`。
- 修复后另外直接启动 `npm run dev -- --host 127.0.0.1 --port <动态端口> --strictPort`，以 HTTP 验证首页和服务端 CSV 均可加载；见 `baseline-startup.txt`。脚本 `npm run smoke:first-dashboard` 启动真实 Vite dev server，再由 Playwright 独立浏览器从首页执行上述导入、计算和周期切换，断言真实 KPI、SVG 路径及每个点的日期/原始值。运行结果见 `smoke-first-dashboard.txt`，截图为 `first-dashboard-default-30-days.png` 与 `first-dashboard-filtered-7-days.png`。
- 两张修复后截图目视仅含仓库合成样例，没有真实用户资料、令牌或凭据；与基线对应截图逐字节一致，分别 SHA-256 `c4de158c8fa0f6e07a913a4d2ef9f9fb48155224b7efa9e369f1100e9b7e7fea`、`2a9381ad3f0bd639594669a1a96a336d836858b3bf5f32f488bc991a3ed6faf7`。
- 对完整工作树执行 Gitleaks，并在暂存后再次扫描 staged 内容，均为 no leaks；空 JSON 报告见 `gitleaks-working-tree.json`。

## 历史故障与本轮阻碍

- 历史 CI 运行 `50013773950`（2026-12-17）曾在指标详情周期比较测试中因页面级 `comparison-status` 匹配六个元素而 strict-mode 失败。根因和既有 scoped-selector 修复有单独调查记录 `../ci-50013773950/failure-investigation.md`；本轮保留该既有测试与检查。
- 基线首次路径烟测缺失脚本是本轮确定并修复的复现障碍。
- 此外基线 `npm ci` 曾瞬时遇到 esbuild `ETXTBSY`，重试成功；非稳定障碍。最终原样 workflow `npm ci` 成功。
- 远程 CI 核验仍是提交后的门槛：本地 `gh` 未登录；此前匿名 GitHub API core 限额耗尽，reset 时间为 2026-12-20 05:40:42 UTC。推送后必须以最终完整 HEAD SHA 查询 GitHub Checks、Actions 与 PR 74，等待所有适用 PR CI 成功。远程 CI 证据不可由本地通过替代。

## CI 保真与执行

`.github/workflows/ci.yml` 相对基线的 31 个 `run` 命令及所有步骤均保持原文及顺序，只增加 `npm run smoke:first-dashboard` 与 always artifact 上传；保留 Pages job。机器比较结果见 `workflow-preservation.txt`。

本地 runner 从该 workflow 的 YAML 顺序提取、以 bash `-e -o pipefail` 执行全部 32 个 shell `run` blocks；32 项均退出 0，包含安装、单测、lint、build、真实首页 smoke 及其余 E2E/PDF/share 检查。逐项命令、返回码、耗时、原始 stdout/stderr 保存在 `workflow/NN.txt`，汇总在 `workflow-results.json`。该轮在提交前的基线 Git checkout 上运行，但测试读取了当时完整的未提交工作树改动；checkout SHA 校验因此核对基线 SHA。它证明本地命令集全绿，不替代提交后针对最终完整 SHA 的 GitHub CI 核验。

## 证据文件

- `runtime-and-baseline.txt`：基线 SHA、运行时版本、基线提交范围、样例 SHA 与截图对比结论。
- `baseline-smoke-missing.txt`：基线 package 命令及脚本缺失的原始错误。
- `baseline-browser.txt`、`baseline-startup.txt`、`npm-ci.txt`：安装、真实应用启动、数据载入及交互实证。
- `smoke-first-dashboard.txt`、`first-dashboard-*.png`、`playwright-results/.last-run.json`：修复后命令、原始浏览器结果、脱敏截图。
- `workflow-preservation.txt`、`workflow-results.json`、`workflow/`：检查保留核对与逐条 CI shell 执行日志。
