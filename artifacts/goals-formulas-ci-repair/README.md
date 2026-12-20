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

## 证据清单

后续补入原始命令日志、修复后同命令日志、当前 CI 恢复烟测结果及可核验的浏览器产物。官方原始日志如仍无法取得，应继续明确标注其不可用状态，不以本地运行结果代替。
