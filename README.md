# MetricDeck

> **Zero-bloat Vue 3 + TypeScript executive telemetry & spatial operations dashboard studio with custom SVG chart primitives.**

[![CI & GitHub Pages](https://github.com/zhyzx35607/metricdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/zhyzx35607/metricdeck/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-cyan.svg)](./LICENSE)

MetricDeck is an ultra-lightweight, dependency-free (Vue 3 runtime only) data cockpit engine built for large-screen command centers and responsive operational portals. Instead of bundling megabytes of third-party charting libraries, every visualization primitive is rendered using pure, strongly-typed SVG geometry math.

---

## Core Architecture

```
src/
├── components/
│   ├── stage/
│   │   └── AutoScaleStage.vue      # 1920×1080 adaptive viewport (fit / fill / scroll + 'F' fullscreen)
│   ├── charts/
│   │   ├── DonutRoseChart.vue      # Polar Nightingale Rose / Ring Donut with interactive highlight
│   │   ├── SparkTrendChart.vue     # Dual-axis smooth area trend + threshold guard + crosshair tooltip
│   │   ├── SpatialGridMap.vue      # Interactive spatial heatmap matrix with sub-metric drilldown
│   │   ├── KpiTickerCard.vue       # Easing numeric ticker + delta badge + inline SVG sparkline
│   │   └── AlertFeedTicker.vue     # Real-time severity filterable telemetry event stream
│   └── studio/
│       └── LiveStudioDrawer.vue    # Preset switcher, theme tokens, live JSON schema editor & snapshot export
├── data/
│   └── presets.ts                  # 5 built-in synthetic industry datasets (Eco-Park, AI Compute, Supply Chain, Finance, Agent Evaluation)
├── utils/
│   ├── geometry.ts                 # Polar sector math, Catmull-Rom smooth paths, axis bounds
│   ├── scale.ts                    # Viewport scale & offset transform calculator
│   ├── validator.ts                # Runtime DashboardDataset JSON schema validator
│   └── snapshot.ts                 # Live vector capture, self-contained SVG/HTML and 2× PNG exports
├── styles/
│   └── theme.css                   # 4 themes, accessible palette overrides, and reduced-motion handling
└── types/
    └── dashboard.ts                # Complete TypeScript domain interfaces
```

---

## Component API Reference

| Component | Key Props | Events | Capabilities |
| :--- | :--- | :--- | :--- |
| `AutoScaleStage` | `designWidth`, `designHeight`, `mode` (`fit \| fill \| scroll`), `enableShortcut` | `fullscreen-change` | Aspect-ratio locked scaling, `ResizeObserver` reactivity, `F` key fullscreen toggle |
| `DonutRoseChart` | `title`, `subtitle`, `sectors: RoseSectorItem[]` | `sector-select` | Toggles Polar Nightingale Rose vs Ring Donut, hover dimming, center KPI readout |
| `SparkTrendChart` | `config: TrendSeriesConfig` | — | Dual Y-axes, gradient area fill, warning threshold dashed guard, hover crosshair |
| `SpatialGridMap` | `title`, `subtitle`, `columns`, `cells: SpatialCell[]` | `cell-select` | 4-band utilization heat matrix with live sub-metric drill-down inspector |
| `KpiTickerCard` | `metric: KpiMetric`, `animate?: boolean` | — | Cubic ease-out `requestAnimationFrame` counter, inverse-trend badge, sparkline |
| `AlertFeedTicker` | `title`, `alerts: AlertEvent[]` | — | Severity tab filtering (`All \| Critical \| Warning \| Info`) with live event counts |
| `LiveStudioDrawer` | `open`, `dataset`, `activeScenario`, `theme`, `scaleMode`, `liveStream` | `close`, `select-scenario`, `apply-dataset`, `export-svg`, `export-html` | Live JSON editing with schema diagnostics, 2.2s telemetry stream simulation, SVG/HTML export |

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start local development server
npm run dev

# 3. Run Vitest unit & component test suite (27 tests)
npm test

# 4. Run strict vue-tsc typecheck and Vite production build
npm run build
```

## Explain a metric change

Open **CSV Scorecards**, import a dated CSV, select a numeric measure with **Sum**, then choose **Explain change** on its scorecard. Compare two calendar months by a text dimension such as region or product. The ranked bars and contribution table show each segment's current value, previous value, and absolute change; segments appearing in only one month are included, and the contributions reconcile to the total change. Select a segment to inspect its source rows, download the analysis as CSV, or save it to a dashboard view.

The synthetic sales sample is [segment-change-sales.csv](public/examples/segment-change-sales.csv). Run the real-browser import, chart, drill-through, and CSV export smoke with:

```bash
node scripts/smoke-segment-change.mjs
```

---

## Extending with Custom Scenarios

1. Define a `DashboardDataset` object matching `src/types/dashboard.ts`.
2. Add your preset to `SCENARIO_PRESETS` in `src/data/presets.ts`, **or** paste any custom JSON payload directly into the **Live Studio Drawer** (`⚙ Live Studio`) at runtime.
3. MetricDeck validates every field (`kpis`, `roseSectors`, `trend.points`, `spatialCells`, `alerts`) via `validateDashboardJson()` before updating the stage.

---

## License

Released under the [MIT License](./LICENSE).
