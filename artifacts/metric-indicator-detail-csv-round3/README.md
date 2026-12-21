# 指标详情筛选与 CSV 烟测证据

本目录保存 2026-12-21 本地烟测生成的脱敏样例。测试使用应用内置演示看板数据，不包含用户上传文件或凭据。

- `smoke.log`：专项浏览器烟测的完整运行记录。
- `indicator-detail-sample.csv`：2026-11-30 至 2026-12-14 筛选结果；下载行与页面观测表中的日期和值逐行一致。
- `indicator-detail-second-filter.csv`：切换至 2026-10-01 至 2026-10-31 后的下载结果，包含合法零值并排除第一组筛选行。
- `indicator-detail-filtered.png`、`indicator-detail-second-filter.png`：两组筛选下的指标详情浏览器截图。
- `dashboard-state-after-close.png`：关闭详情后看板场景与日期范围仍保留的截图。
- `workflow-local.log`：仓库 CI 工作流 shell 命令的本地执行记录；逐步结果以日志末尾记录为准。它不代表 GitHub Actions 远端状态。

烟测通过条件包括：筛选后的表格观测值与导出 CSV 完全相同、导出不混入比较计算结果、第二组筛选不残留首组数据，以及关闭详情后筛选状态保留。
