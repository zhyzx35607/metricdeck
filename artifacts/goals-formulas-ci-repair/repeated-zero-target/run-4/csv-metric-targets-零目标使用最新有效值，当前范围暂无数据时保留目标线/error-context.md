# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: csv-metric-targets.spec.ts >> 零目标使用最新有效值，当前范围暂无数据时保留目标线
- Location: e2e/csv-metric-targets.spec.ts:124:1

# Error details

```
Error: Channel closed
```

```
Error: page.goto: Target page, context or browser has been closed
Call log:
  - navigating to "http://127.0.0.1:5173/", waiting until "load"

```

```
Error: apiRequestContext._wrapApiCall: Target page, context or browser has been closed
```