# 目标与公式 CI 回归证据

## 失败运行

- GitHub Actions 运行：`50648064740`
- 失败提交：`031da7a297ff7bfd03bec15261f26c9d008b1705`
- 官方 Actions 原始日志尚未取得，访问需要仓库认证，匿名 API 查询也受到限流。因此无法据此确认官方运行的首个异常或完整失败堆栈。

## 本地基线复现

- 基线提交：`69dc1b376845ce1b288b36714f84a1dcbe43ff1b`
- `npm ci` 和 `npm run build` 均退出 0。
- 目标相关 E2E 命令 `METRICDECK_TEST_PREVIEW=1 npm run test:e2e -- e2e/chart-goal-lines.spec.ts e2e/csv-metric-targets.spec.ts --workers=1` 结果为 2 项通过、1 项失败。
- 失败测试位于 `e2e/csv-metric-targets.spec.ts:124`，30 秒后超时。

## 根因、修复与复验

本地基线确认了超时，但它不能单独说明超时原因。根因、修复内容和修复后同命令复验结果待进一步核实后补充。

截至 2026-12-20，本分支 HEAD 相对上述基线新增了恢复烟测脚本和验证记录，没有修改目标或公式的产品源码。因此目前不能将分支提交说明或本地通过记录视为根因已确认、产品修复已验证或 GitHub Actions 已恢复。

## 后续本地验证

- `repeated-zero-target/summary.txt` 记录零目标用例连续 3 次通过；第 4 次记录在页面导航时出现 `Channel closed`，目标页尚未加载完成。这组结果不构成稳定复现的产品失败，也不能证明原 CI 已修复。
- 2026-12-20 执行 `METRICDECK_SMOKE_ARTIFACT_DIR=artifacts/goals-formulas-ci-repair/current-smoke node scripts/smoke-current-ci-recovery.mjs`，五个串行用例中 2 项通过、3 项超时：零目标用例和筛选明细 CSV 用例各超时 30 秒，公式用例超时 60 秒。各失败快照及 trace 位于 `current-smoke/` 对应测试目录。
- 本轮调查时机器仍有较高负载，且有其他构建和浏览器测试进程并行运行；这只能作为环境争用的可能背景，不能据此认定超时由争用导致。
- 因此，本轮结果不用于判定产品缺陷或宣称 CI 已恢复。官方 Actions 原始日志仍不可用；根因、产品修复及同命令修复后复验均待取得可靠证据后再补充。

## 证据清单

现存证据包括基线超时记录、三次零目标用例通过记录、第 4 次导航关闭记录，以及上述当前烟测产物。后续如取得，应补入官方原始日志和修复后同命令日志；官方原始日志如仍无法取得，应继续明确标注其不可用状态，不以本地运行结果代替。
