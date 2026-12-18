<template>
  <div class="csv-scorecards" data-testid="csv-dashboard">
    <header class="scorecards-header">
      <button v-if="!readOnlyShare" class="back-button" type="button" @click="emit('close')">← 返回经营看板</button>
      <div class="heading">
        <p class="eyebrow">MetricDeck · 表格数据分析</p>
        <h1>{{ readOnlyShare?.view.name ?? 'CSV 指标分析' }}</h1>
      </div>
      <div class="header-actions">
        <p v-if="!readOnlyShare" class="save-status" role="status">{{ saveStatus }}</p>
        <button
          v-if="!readOnlyShare && (viewMetrics.length || derivedMetrics.length || savedViews.length)"
          class="back-button"
          type="button"
          data-testid="dashboard-view-open"
          @click="dashboardViewsOpen = !dashboardViewsOpen"
        >
          {{ dashboardViewsOpen ? '指标卡' : '已保存的视图' }}
        </button>
        <button
          v-if="!dashboardViewsOpen && !readOnlyShare"
          class="primary-button"
          type="button"
          data-testid="csv-export-html"
          :disabled="metrics.length === 0"
          @click="exportSnapshot"
        >
          导出 HTML 报告
        </button>
        <button
          v-if="!dashboardViewsOpen && !readOnlyShare"
          class="back-button"
          type="button"
          data-testid="csv-export-trend"
          :disabled="metrics.length === 0"
          @click="exportTrendCsv"
        >
          下载趋势数据 CSV
        </button>
        <button
          v-if="!dashboardViewsOpen && !readOnlyShare"
          class="back-button"
          type="button"
          data-testid="csv-export-filtered-details"
          :disabled="!table || filteredDetails.rows.length === 0"
          @click="exportFilteredDetailsCsv"
        >
          下载筛选明细 CSV
        </button>
        <p v-if="detailExportStatus" class="detail-export-status" role="status" data-testid="csv-export-filtered-details-status">{{ detailExportStatus }}</p>
        <button
          v-if="table && !readOnlyShare"
          class="back-button"
          type="button"
          data-testid="pivot-table-open"
          @click="pivotTableOpen = !pivotTableOpen"
        >
          {{ pivotTableOpen ? '收起透视表' : '透视表分析' }}
        </button>
      </div>
    </header>

    <main class="scorecards-content">
      <template v-if="!readOnlyShare">
      <section class="setup-panel" aria-labelledby="upload-title">
        <div class="upload-copy">
          <p class="eyebrow">从表格数据开始</p>
          <h2 id="upload-title">导入 CSV，创建指标看板</h2>
          <p>选择日期字段和数值指标，比较两个日期区间的变化。</p>
        </div>
        <div class="upload-actions">
          <label class="upload-button" for="csv-file-input">选择 CSV 文件</label>
          <input id="csv-file-input" data-testid="csv-file-input" type="file" accept=".csv,text/csv" @change="handleFile" />
          <a class="sample-link" href="/examples/subscription-metrics.csv" download>下载订阅指标样例</a>
          <a class="sample-link" href="/examples/region-month-sales.csv" download>下载地区月度销售样例</a>
          <a class="sample-link" href="/examples/monthly-targets-sales.csv" download>下载月度目标核算样例</a>
        </div>
        <p v-if="fileName" class="file-name" data-testid="csv-file-name">{{ fileName }} · {{ table?.rows.length ?? 0 }} 行</p>
        <p v-if="errorMessage" class="error-message" role="alert">{{ errorMessage }}</p>
      </section>

      <section v-if="derivedMetrics.length" class="derived-measures-panel" aria-label="用于仪表盘视图的派生指标">
        <div>
          <p class="eyebrow">公式指标</p>
          <h2>将已保存的派生指标加入仪表盘视图</h2>
        </div>
        <label v-for="metric in derivedMetrics" :key="metric.id ?? metric.column" class="measure-option">
          <input v-model="selectedDerivedMeasures" type="checkbox" :value="metric.id ?? metric.column" :data-testid="`derived-view-measure-${metric.id ?? metric.column}`" />
          <span>{{ metric.column }}</span>
        </label>
      </section>

      <template v-if="table">
        <PivotTable
          v-if="pivotTableOpen && !readOnlyShare"
          :key="fileName"
          :table="scorecardData!"
          :source-name="fileName"
          @close="pivotTableOpen = false"
        />
        <section class="configuration-panel" aria-label="指标卡设置">
          <div class="config-field">
            <label for="csv-date-column">日期列</label>
            <select id="csv-date-column" data-testid="csv-date-column" v-model="dateColumn">
              <option v-for="header in table.headers" :key="header" :value="header">{{ header }}</option>
            </select>
          </div>
          <div class="config-field">
            <label for="csv-aggregation">指标算法</label>
            <select id="csv-aggregation" data-testid="csv-aggregation" v-model="aggregation">
              <option value="sum">求和</option>
              <option value="count">计数</option>
              <option value="average">均值</option>
            </select>
          </div>
          <div class="config-field">
            <label for="csv-period">记分卡日期范围</label>
            <select id="csv-period" data-testid="csv-period" v-model.number="period">
              <option :value="7">最近 7 天</option>
              <option :value="30">最近 30 天</option>
              <option :value="90">最近 90 天</option>
            </select>
          </div>
          <div class="config-field">
            <label for="csv-moving-average-window">移动平均线</label>
            <select id="csv-moving-average-window" data-testid="csv-moving-average-window" v-model.number="movingAverageWindow" :disabled="aggregation === 'average'">
              <option :value="0">不叠加</option>
              <option :value="7">7 日</option>
              <option :value="30">30 日</option>
            </select>
          </div>
          <div class="config-field">
            <label for="csv-missing-date-policy">缺失日期口径</label>
            <select id="csv-missing-date-policy" data-testid="csv-missing-date-policy" v-model="missingDatePolicy">
              <option value="leave">缺失日期留空</option>
              <option value="zero">缺失日期补零</option>
            </select>
          </div>
          <div class="config-field measures-field">
            <span class="field-label">数值指标</span>
            <div v-if="measureColumns.length" class="measure-list">
              <label v-for="column in measureColumns" :key="column" class="measure-option">
                <input
                  v-model="selectedMeasures"
                  type="checkbox"
                  :value="column"
                  :data-testid="`csv-measure-${column}`"
                />
                <span>{{ column }}</span>
              </label>
            </div>
            <p v-else class="field-hint">没有识别到数值列。</p>
          </div>
          <p class="field-hint smoothing-help" data-testid="moving-average-method">
            {{ smoothingDescription }}
          </p>
        </section>

        <section class="monthly-target-panel" data-testid="monthly-target-panel" aria-labelledby="monthly-target-title">
          <div class="section-heading">
            <div><p class="eyebrow">经营复盘</p><h2 id="monthly-target-title">月度目标</h2></div>
            <span>按所选指标求和</span>
          </div>
          <form class="monthly-target-form" @submit.prevent="saveMonthlyTargetValue">
            <div class="config-field">
              <label for="monthly-target-metric">可求和指标</label>
              <select id="monthly-target-metric" v-model="monthlyTargetColumn" data-testid="monthly-target-metric" :disabled="!selectedMeasures.length">
                <option v-if="!selectedMeasures.length" value="">请先勾选数值指标</option>
                <option v-for="column in selectedMeasures" :key="column" :value="column">{{ column }}</option>
              </select>
            </div>
            <div class="config-field">
              <label for="monthly-target-month">目标月份</label>
              <input id="monthly-target-month" v-model="monthlyTargetMonth" type="month" required data-testid="monthly-target-month" />
            </div>
            <div v-if="dimensionColumns.length" class="config-field">
              <label for="monthly-target-dimension">业务筛选字段</label>
              <select id="monthly-target-dimension" v-model="businessDimension" data-testid="monthly-target-dimension" @change="clearFilterPresetInvalidWarning">
                <option v-for="column in dimensionColumns" :key="column" :value="column">{{ column }}</option>
              </select>
            </div>
            <div v-if="businessDimension" class="config-field">
              <label for="monthly-target-region">{{ businessDimension }}</label>
              <select id="monthly-target-region" v-model="businessValue" data-testid="monthly-target-region" @change="clearFilterPresetInvalidWarning">
                <option value="">全部{{ businessDimension }}</option>
                <option v-for="value in dimensionValues" :key="value" :value="value">{{ value }}</option>
              </select>
            </div>
            <div class="config-field">
              <label for="monthly-target-value">正数目标值</label>
              <input id="monthly-target-value" v-model="monthlyTargetInput" type="number" step="any" min="0" required data-testid="monthly-target-value" placeholder="输入目标值" />
            </div>
            <button type="submit" class="primary-button" data-testid="monthly-target-save" :disabled="!canSaveMonthlyTarget">{{ selectedMonthlyTarget ? '保存修改' : '保存月度目标' }}</button>
          </form>
          <p class="field-hint">统计口径 · {{ monthlyFilterSummary }}。目标按指标和月份保存，日期与业务筛选同时作用于实际值。</p>
          <p v-if="monthlyTargetStatus" class="field-hint" role="status">{{ monthlyTargetStatus }}</p>
          <template v-if="monthlyTargetProgress">
            <div class="monthly-target-values">
              <div><span>当月实际值</span><strong data-testid="monthly-target-actual">{{ monthlyTargetProgress.actual === null ? '暂无数据' : formatValue(monthlyTargetProgress.actual) }}</strong></div>
              <div><span>月度目标值</span><strong>{{ formatValue(monthlyTargetProgress.target) }}</strong></div>
              <div><span>完成率</span><strong data-testid="monthly-target-completion">{{ monthlyTargetProgress.completionPercent === null ? '暂无数据' : `${monthlyTargetProgress.completionPercent.toFixed(1)}%` }}</strong></div>
            </div>
            <p class="monthly-target-cutoff">数据截止日期 · {{ monthlyTargetProgress.dataCutoffDate ?? '暂无符合条件的数据' }}</p>
            <p v-if="monthlyTargetProgress.actual === null" class="field-hint">当前月份和筛选条件内暂无有效数值。</p>
            <p v-else-if="monthlyTargetProgress.exceeded > 0" class="monthly-target-gap is-positive" data-testid="monthly-target-exceeded">超出 {{ formatValue(monthlyTargetProgress.exceeded) }}</p>
            <p v-else class="monthly-target-gap" data-testid="monthly-target-remaining">{{ monthlyTargetProgress.remaining > 0 ? `还差 ${formatValue(monthlyTargetProgress.remaining)}` : '已达到目标' }}</p>
          </template>
          <p v-else class="field-hint">选择指标和月份，保存目标后查看实际值、完成率与差额。</p>
        </section>

        <section class="data-preview" aria-labelledby="preview-title">
          <div class="section-heading">
            <div>
              <p class="eyebrow">数据预览</p>
              <h2 id="preview-title">{{ fileName }}</h2>
            </div>
            <span>共 {{ filteredDetails.rows.length }} 行 · 显示 {{ previewRows.length }} 行 · {{ filteredDetails.headers.length }} 列</span>
          </div>
          <p v-if="filteredDetailsEmptyMessage" class="field-hint" role="status" data-testid="csv-filtered-details-empty">{{ filteredDetailsEmptyMessage }}</p>
          <div class="table-scroll">
            <table v-if="previewRows.length">
              <thead><tr><th v-for="header in filteredDetails.headers" :key="header">{{ header }}</th></tr></thead>
              <tbody>
                <tr v-for="(row, rowIndex) in previewRows" :key="rowIndex">
                  <td v-for="(value, columnIndex) in row" :key="columnIndex">{{ value }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="contribution-entry" aria-label="指标变化拆解">
          <div>
            <p class="eyebrow">业务复盘</p>
            <h2>比较周期与拆解变化</h2>
            <p>并排比较两期总值、差额和涨跌比例，也可按分类查看变化来源。</p>
          </div>
          <div class="analysis-actions">
            <button
              type="button"
              class="metric-detail-button"
              data-testid="period-comparison-open"
              :disabled="dateColumns(table).length === 0 || measureColumns.length === 0"
              @click="openPeriodComparison"
            >并排比较周期</button>
            <button
              type="button"
              class="metric-detail-button"
              data-testid="contribution-open-count"
              :disabled="dateColumns(table).length === 0"
              @click="openCountAnalysis"
            >拆解记录数变化</button>
          </div>
        </section>

        <PeriodComparison
          v-if="periodComparisonOpen && table"
          :key="`period-${fileName}`"
          :table="scorecardData!"
          :business-filter="businessFilterLabel"
          :source-name="fileName"
          :initial-date-column="dateColumn"
          :initial-measure-column="selectedMeasures[0] ?? measureColumns[0] ?? ''"
          :aggregation="aggregation"
          :default-period="period"
          @close="periodComparisonOpen = false"
        />

        <ChangeContributions
          v-if="segmentChangeMetric && table"
          :key="segmentChangeMetric"
          :table="scorecardData!"
          :initial-date-column="dateColumn"
          :initial-measure-column="segmentChangeMetric === '__record_count__' ? '' : segmentChangeMetric"
          :initial-metric-type="segmentChangeType"
          @close="segmentChangeMetric = ''"
        />

        <template v-if="metrics.length && !dashboardViewsOpen && !segmentChangeMetric && !periodComparisonOpen">
          <section class="period-summary" aria-label="指标日期区间">
            <div><span class="period-label">当前期间</span><strong>{{ metrics[0]?.summary.currentLabel }}</strong></div>
            <div><span class="period-label">对比期间</span><strong data-testid="previous-period-label">{{ metrics[0]?.summary.previousLabel }}</strong></div>
          </section>

          <section class="scorecard-grid" aria-label="指标卡">
            <article v-for="metric in metrics" :key="metric.column" class="metric-card" :data-testid="`csv-kpi-${metric.column}`">
              <div class="metric-card-heading">
                <h2>{{ metric.column }}</h2>
                <span class="aggregation-tag">{{ aggregationLabel }}</span>
              </div>
              <p class="metric-value" :title="formatValue(metric.summary.currentValue)">{{ formatValue(metric.summary.currentValue) }}</p>
              <p class="metric-change" :class="changeClass(metric.summary.changePercent)">{{ formatChange(metric.summary.changePercent) }}</p>
              <div class="metric-comparison">
                <span>{{ metric.summary.previousLabel }}</span>
                <strong>{{ metric.summary.previousValue === null ? '无数据' : formatValue(metric.summary.previousValue) }}</strong>
              </div>
              <div v-if="metricTargets[metric.column]" class="metric-target-progress" :class="`target-${metricTargetProgress(metric)!.status}`" :data-testid="`csv-target-status-${metric.column}`" role="status">
                <strong>{{ metricTargets[metric.column]!.name }} · {{ metricTargetProgress(metric)!.label }}</strong>
                <span>{{ metricTargetProgress(metric)!.current === null ? '最新有效值：暂无数据' : `最新有效值 ${formatValue(metricTargetProgress(metric)!.current!)}` }}</span>
                <span>{{ metricTargetProgress(metric)!.detail }}</span>
              </div>
              <button type="button" class="metric-detail-button" :data-testid="`csv-target-open-${metric.column}`" @click="openTarget(metric.column)">
                {{ goalsFor(metric.column).length ? '查看目标' : '配置目标' }}
              </button>
              <button type="button" class="metric-detail-button" :data-testid="`segment-change-open-${metric.column}`" @click="openMetricAnalysis(metric.column)">拆解涨跌</button>
            </article>
          </section>

          <section v-if="targetProgressViews.length" class="target-progress-grid" aria-label="指标目标进度" data-testid="csv-target-progress">
            <article v-for="item in targetProgressViews" :key="`${item.metricId}-${item.goal.period}`" class="target-progress-card" :data-testid="`csv-target-progress-${item.metric.column}-${item.goal.period}`">
              <header>
                <div><p class="eyebrow">{{ item.goal.period === 'week' ? '本周' : '本月' }}目标 · {{ item.methodLabel }}</p><h2>{{ item.metric.column }}</h2></div>
                <span>{{ item.goal.direction === 'increase' ? '越高越好' : '越低越好' }}</span>
              </header>
              <p class="target-period">{{ item.progress.periodStart }} 至 {{ item.progress.periodEnd }}</p>
              <div class="target-values">
                <span>当前值<strong>{{ item.progress.current === null ? '暂无数据' : formatValue(item.progress.current) }}</strong></span>
                <span>{{ item.goal.direction === 'decrease' ? '目标上限' : '目标值' }}<strong>{{ formatValue(item.progress.target) }}</strong></span>
                <span v-if="item.progress.completionPercent !== null">完成进度<strong>{{ Math.round(item.progress.completionPercent) }}%</strong></span>
              </div>
              <div class="target-scale" role="img" :aria-label="`${item.metric.column} 当前值与目标线`">
                <span class="target-scale-line" :style="{ left: `${targetScalePosition(item.progress.current, item.progress.target)}%` }" />
                <span v-if="item.progress.current !== null" class="target-scale-current" :style="{ left: `${currentScalePosition(item.progress.current, item.progress.target)}%` }" />
              </div>
              <p class="target-scale-legend"><span>● 当前值</span><span>│ 目标线</span></p>
              <p class="target-gap" :data-reached="item.progress.reached">{{ describeTargetGap(item) }}</p>
            </article>
          </section>

          <BusinessEventEditor
            :model-value="businessEvents"
            :metrics="eventMetricOptions"
            :default-date="metrics[0]?.chartTrend.at(-1)?.date"
            @update:model-value="updateBusinessEvents"
            @locate="locateBusinessEvent"
          />
          <div v-if="locatedBusinessEvent" class="event-location" role="status">
            <span>已定位 {{ locatedBusinessEvent.title }} · {{ locatedBusinessEvent.startDate }}<template v-if="locatedBusinessEvent.endDate !== locatedBusinessEvent.startDate"> 至 {{ locatedBusinessEvent.endDate }}</template></span>
            <button type="button" @click="locatedEventId = null">显示完整趋势</button>
          </div>
          <BusinessEventDetails :event="selectedBusinessEvent" @close="selectedEventId = null" />

          <p v-if="chartImageError" class="error-message" role="alert">{{ chartImageError }}</p>
          <section class="trend-card csv-indexed-trend-card" aria-label="跨指标基准对比">
            <IndexedTrendChart
              v-model:enabled="indexedTrendEnabled"
              :series="indexedTrendSeries"
              title="CSV 指标基准对比"
              test-id="csv-indexed-trend"
            />
          </section>
          <section v-if="!indexedTrendEnabled" class="trend-grid" aria-label="指标趋势">
            <article v-for="metric in displayedMetrics" :key="metric.column" class="trend-card" data-testid="scorecard-chart">
              <div class="section-heading trend-heading">
                <div><p class="eyebrow">趋势 · {{ period }} 天</p><h2>{{ metric.column }}</h2></div>
                <div class="trend-actions">
                  <span>{{ metric.displayTrend.length }} 个数据点</span>
                  <select :value="chartTypes[metric.column] ?? 'line'" :data-testid="`csv-chart-type-${metric.column}`" :aria-label="`${metric.column}图表类型`" @change="updateChartType(metric.column, ($event.target as HTMLSelectElement).value as MetricChartType)">
                    <option value="line">折线图</option><option value="bar">柱状图</option>
                  </select>
                  <button
                    class="trend-download"
                    type="button"
                    data-testid="csv-chart-image-download"
                    :aria-label="`下载${metric.column}趋势图图片`"
                    :disabled="!metric.displayTrend.length"
                    @click="exportChartImage($event, metric)"
                  >下载图片</button>
                </div>
              </div>
              <MetricTargetEditor :metric-id="metric.column" :target="metricTargets[metric.column]" @save="updateMetricTarget(metric.column, $event)" />
              <div v-if="movingAverageWindow && aggregation !== 'average'" class="trend-legend" aria-label="趋势图例">
                <span><i class="raw-key" />原始每日{{ aggregationLabel }}</span>
                <span><i class="average-key" />{{ movingAverageWindow }} 日移动平均</span>
              </div>
              <svg v-if="metric.displayTrend.length || metricTargets[metric.column]" viewBox="0 0 640 220" role="img" :aria-label="`${metric.column} 趋势图`">
                <line class="chart-grid-line" x1="30" y1="32" x2="610" y2="32" />
                <line class="chart-grid-line" x1="30" y1="104" x2="610" y2="104" />
                <line class="chart-grid-line" x1="30" y1="176" x2="610" y2="176" />
                <path v-if="chartTypes[metric.column] !== 'bar'" class="chart-series" :d="chartPath(metric.displayTrend, 'value', metric.column)" />
                <template v-else>
                  <rect v-for="(coordinate, index) in chartCoordinates(metric.displayTrend, metric.column).filter(point => point.rawY !== null)" :key="index" class="chart-bar" :x="coordinate.x - chartBarWidth(metric.displayTrend) / 2" :y="Math.min(coordinate.rawY!, chartScale(metric.displayTrend, metric.column).y(0))" :width="chartBarWidth(metric.displayTrend)" :height="Math.max(1, Math.abs(chartScale(metric.displayTrend, metric.column).y(0) - coordinate.rawY!))" rx="2" />
                </template>
                <path
                  v-if="movingAverageWindow && aggregation !== 'average'"
                  class="moving-average-series"
                  data-testid="moving-average-series"
                  :d="chartPath(metric.displayTrend, 'movingAverage', metric.column)"
                />
                <circle
                  v-for="point in metric.displayTrend.filter(point => point.value !== null)"
                  :key="`${point.date}-raw`"
                  class="chart-dot"
                  :data-date="point.date"
                  :data-original-value="point.value"
                  :data-moving-average="point.movingAverage ?? ''"
                  :data-days-included="point.daysIncluded ?? 0"
                  :cx="chartCoordinateFor(metric.displayTrend, point.date, metric.column)?.x ?? undefined"
                  :cy="chartCoordinateFor(metric.displayTrend, point.date, metric.column)?.rawY ?? undefined"
                  r="4"
                >
                  <title>{{ chartTooltip(point) }}</title>
                </circle>
                <template v-if="movingAverageWindow && aggregation !== 'average'">
                  <circle
                    v-for="point in metric.displayTrend.filter(point => point.movingAverage !== null)"
                    :key="`${point.date}-average`"
                    class="chart-average-hit"
                    :data-date="point.date"
                    :data-original-value="point.value ?? ''"
                    :data-moving-average="point.movingAverage"
                    :data-days-included="point.daysIncluded"
                    :cx="chartCoordinateFor(metric.displayTrend, point.date, metric.column)?.x ?? undefined"
                    :cy="chartCoordinateFor(metric.displayTrend, point.date, metric.column)?.averageY ?? undefined"
                    r="8"
                  >
                    <title>{{ chartTooltip(point) }}</title>
                  </circle>
                </template>
                <g v-if="metricTargets[metric.column]" :data-testid="`csv-target-line-${metric.column}`">
                  <line class="chart-target-line" x1="30" x2="610" :y1="chartScale(metric.displayTrend, metric.column).y(metricTargets[metric.column]!.value)" :y2="chartScale(metric.displayTrend, metric.column).y(metricTargets[metric.column]!.value)" />
                  <text class="chart-target-label" x="606" :y="chartScale(metric.displayTrend, metric.column).y(metricTargets[metric.column]!.value) - 7" text-anchor="end">{{ metricTargets[metric.column]!.name }} · {{ formatValue(metricTargets[metric.column]!.value) }}</text>
                </g>
                <BusinessEventOverlay
                  :events="businessEvents.events"
                  :points="eventPoints(metric.displayTrend, metric.column)"
                  :metric-ids="[metric.column]"
                  :hidden="businessEvents.hidden"
                  :left="30" :right="610" :top="32" :bottom="176"
                  @select="selectedEventId = $event.id"
                />
                <text class="chart-axis-label" x="30" y="207">{{ metric.displayTrend[0]?.label }}</text>
                <text class="chart-axis-label" x="610" y="207" text-anchor="end">{{ metric.displayTrend.at(-1)?.label }}</text>
              </svg>
              <p v-if="!metric.displayTrend.some(point => point.value !== null && Number.isFinite(point.value))" class="no-chart-data">{{ metricTargets[metric.column] ? '暂无有效数据，目标线将保留显示。' : '当前日期范围内没有数据。' }}</p>
            </article>
          </section>
        </template>
        <section v-else-if="!dashboardViewsOpen && !segmentChangeMetric && !periodComparisonOpen" class="empty-metrics" aria-live="polite">
          <h2>选择数值指标以创建指标卡</h2>
          <p>勾选上方的数值列，查看最近 {{ period }} 天的求和或均值。</p>
        </section>
      </template>
      </template>
      <DashboardViews
        v-if="dashboardViewsOpen || readOnlyShare"
        :metrics="viewMetrics"
        :filters="viewFilters"
        :date-window="readOnlyShare ? null : monthlyDateWindow"
        :views="viewList"
        :filter-presets="filterPresets"
        :active-filter-preset-id="activeFilterPresetId"
        :filter-preset-invalid-message="filterPresetInvalidMessage"
        :draft-cards="draftCards"
        :active-view-id="readOnlyShare?.view.id ?? activeViewId"
        :read-only="Boolean(readOnlyShare)"
        :source-name="readOnlyShare?.sourceName ?? fileName"
        :share-url="shareUrl"
        :annotations="viewAnnotations"
        :business-events="displayedBusinessEvents"
        @save="saveView"
        @rename="renameView"
        @duplicate="duplicateView"
        @delete="deleteView"
        @select="selectView"
        @layout="updateViewLayout"
        @annotation="addViewAnnotation"
        @share="shareView"
        @export="exportViewHtml"
        @business-events-change="updateBusinessEvents"
        @event-locate="locateBusinessEvent"
        @event-clear="locatedEventId = null"
        @create-filter-preset="createFilterPreset"
        @select-filter-preset="selectFilterPreset"
        @rename-filter-preset="renameFilterPreset"
        @delete-filter-preset="deleteFilterPreset"
        @presentation-change="handlePresentationChange"
        @target-change="updateMetricTarget"
        @chart-type-change="updateChartType"
      />
    </main>
    <dialog ref="targetDialog" class="target-dialog" aria-label="指标目标设置" data-testid="csv-target-dialog">
      <MetricGoalPanel
        v-if="selectedTargetMetric && selectedTargetValues"
        :key="selectedTargetMetric.column"
        :metric-id="targetMetricId(selectedTargetMetric.column)"
        :metric-label="selectedTargetMetric.column"
        unit=""
        :current-value="selectedTargetMetric.summary.currentValue"
        :period-values="selectedTargetValues.values"
        :as-of-date="selectedTargetValues.asOfDate"
        :observations="[]"
        :aggregation="selectedTargetAggregation"
        :aggregation-options="['sum', 'count', 'average']"
        :goals="goalsFor(selectedTargetMetric.column)"
        @save="saveTarget"
        @aggregation-change="selectedTargetAggregation = $event"
        @close="closeTarget"
      />
    </dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import {
  dateColumns,
  dateValue,
  numericColumns,
  numericValue,
  parseCsv,
  summarizeMetric,
  type Aggregation,
  type CsvTable,
  type ReportingPeriod
} from './data'
import { buildScorecardSnapshot } from './snapshot'
import type { ScorecardSmoothing, ScorecardTrendPoint, SnapshotMetric, SnapshotMonthlyTarget } from './snapshot'
import {
  addMovingAverage,
  aggregateDailyTrend,
  type DailyTrendPoint,
  type MissingDatePolicy,
  type MovingAverageWindow
} from '../trend-smoothing/calculations'
import DashboardViews from '../dashboard-views/DashboardViews.vue'
import { buildDashboardViewHtml } from '../dashboard-views/export'
import PivotTable from '../pivot-table/PivotTable.vue'
import ChangeContributions from '../change-contributions/ChangeContributions.vue'
import PeriodComparison from '../period-comparison/PeriodComparison.vue'
import BusinessEventEditor from '../business-event-annotations/BusinessEventEditor.vue'
import BusinessEventOverlay from '../chart-annotations/BusinessEventOverlay.vue'
import BusinessEventDetails from '../business-event-annotations/BusinessEventDetails.vue'
import { downloadChartImage } from '../chart-image-export/exportSvgChart'
import { normalizeBusinessEventState, type BusinessEvent, type BusinessEventState } from '../business-event-annotations/events'
import type { BusinessEventPoint } from '../chart-annotations/geometry'
import IndexedTrendChart from '../indexed-trends/IndexedTrendChart.vue'
import type { IndexedTrendSeries } from '../indexed-trends/calculations'
import MetricGoalPanel from '../metric-goals/ui/MetricGoalPanel.vue'
import { calculateGoalProgress, loadMetricGoals, saveMetricGoal, type MetricGoal, type MetricAggregation } from '../metric-goals/data/goal'
import { calculateCsvTargetPeriodValues } from '../metric-targets/csv-period'
import MetricTargetEditor from '../metric-targets/MetricTargetEditor.vue'
import { copyMetricTargets, isMetricChartTypeMap, isMetricTargetMap, metricTargetDescription, metricTargetScale, type MetricChartType, type MetricTarget } from '../metric-targets/targets'
import { calculateMonthlyTargetProgress, loadMonthlyTargets, saveMonthlyTarget, type MonthlyTarget } from '../monthly-targets/monthlyTarget'
import {
  createDashboardFilterPreset,
  deleteDashboardFilterPreset,
  listDashboardFilterPresets,
  renameDashboardFilterPreset,
  type DashboardFilterPreset
} from '../dashboard-filter-presets/presets'
import {
  createDashboardView,
  defaultCards,
  deserializeDashboardView,
  duplicateDashboardView,
  serializeDashboardView,
  syncDashboardCards,
  type DashboardCard,
  type DashboardFilters,
  type DashboardShare,
  type DashboardView
} from '../dashboard-views/views'

const props = withDefaults(defineProps<{ derivedMetrics?: SnapshotMetric[] }>(), { derivedMetrics: () => [] })
const emit = defineEmits<{ close: [] }>()
const storageKey = 'metricdeck.csv-scorecards.v1'
const table = ref<CsvTable | null>(null)
const segmentChangeMetric = ref('')
const periodComparisonOpen = ref(false)
const indexedTrendEnabled = ref(false)
const pivotTableOpen = ref(false)
const segmentChangeType = ref<'sum' | 'count' | 'average'>('sum')
const csvText = ref('')
const fileName = ref('')
const dateColumn = ref('')
const selectedMeasures = ref<string[]>([])
const selectedDerivedMeasures = ref<string[]>([])
const metricTargets = ref<Record<string, MetricTarget>>({})
const chartTypes = ref<Record<string, MetricChartType>>({})
const aggregation = ref<Aggregation>('sum')
const period = ref<ReportingPeriod>(30)
const movingAverageWindow = ref<0 | 7 | 30>(0)
const missingDatePolicy = ref<MissingDatePolicy>('leave')
const monthlyTargetColumn = ref('')
const monthlyTargetMonth = ref('')
const monthlyTargetInput = ref('')
const monthlyTargetStatus = ref('')
const monthlyTargetRecords = ref<MonthlyTarget[]>(loadMonthlyTargets())
const businessDimension = ref('')
const businessValue = ref('')
const detailExportStatus = ref('')
const errorMessage = ref('')
const chartImageError = ref('')
const saveStatus = ref('')
const dashboardViewsOpen = ref(false)
const savedViews = ref<DashboardView[]>([])
const activeViewId = ref<string | null>(null)
const filterPresets = ref<DashboardFilterPreset[]>([])
const activeFilterPresetId = ref<string | null>(null)
const filterPresetSourceKey = ref('')
const filterPresetInvalidMessage = ref('')
const draftCards = ref<DashboardCard[]>([])
const draftAnnotations = ref<string[]>([])
const businessEvents = ref<BusinessEventState>({ events: [], hidden: false })
const selectedEventId = ref<string | null>(null)
const locatedEventId = ref<string | null>(null)
const shareUrl = ref('')
const readOnlyShare = ref<DashboardShare | null>(typeof window === 'undefined' ? null : deserializeDashboardView(window.location.href))
const metricGoals = ref<MetricGoal[]>(loadMetricGoals())
const targetDialog = ref<HTMLDialogElement>()
const selectedTargetColumn = ref('')
const viewStorageKey = 'metricdeck.dashboard-views.v1'
interface DashboardPresentationSnapshot {
  activeViewId: string | null
  filters: DashboardFilters
  monthlyTargetColumn: string
  monthlyTargetMonth: string
  monthlyTargetInput: string
  activeFilterPresetId: string | null
  draftCards: DashboardCard[]
  draftAnnotations: string[]
  businessEvents: BusinessEventState
  selectedEventId: string | null
  locatedEventId: string | null
  shareUrl: string
  segmentChangeMetric: string
}

const presentationSnapshot = ref<DashboardPresentationSnapshot | null>(null)
const suppressPresentationPersistence = ref(false)
let presentationChangeSequence = 0
const derivedMetrics = computed(() => props.derivedMetrics)
const aggregationLabel = computed(() => aggregation.value === 'sum' ? '求和' : aggregation.value === 'count' ? '计数' : '平均值')
const movingAverageEnabled = computed(() => movingAverageWindow.value !== 0 && aggregation.value !== 'average')
const smoothingDescription = computed(() => {
  if (aggregation.value === 'average') return '移动平均支持每日求和或计数；请将指标算法切换为其中一种后启用。'
  if (!movingAverageWindow.value) return '先按日期列汇总每日求和或计数，再计算最近 7 日或 30 日的平均值。缺失日期可留空或按零计入；悬浮提示会显示窗口实际参与天数。'
  const missingRule = missingDatePolicy.value === 'zero' ? '缺失日期按 0 计入分母' : '缺失日期不进入分子和分母'
  return `口径：按 ${dateColumn.value} 每日${aggregationLabel.value}后，计算最近 ${movingAverageWindow.value} 个日历日的平均值；${missingRule}。不足完整窗口时按已有日期计算，并在悬浮提示显示参与天数。`
})

const measureColumns = computed(() => table.value
  ? numericColumns(table.value).filter((column) => column !== dateColumn.value)
  : [])
const dimensionColumns = computed(() => {
  if (!table.value) return []
  const excluded = new Set([...numericColumns(table.value), ...dateColumns(table.value), dateColumn.value])
  return table.value.headers.filter(column => !excluded.has(column))
})
const dimensionValues = computed(() => [...new Set(table.value?.rows.map(row => row[businessDimension.value] ?? '').filter(Boolean))].sort())
const scorecardData = computed<CsvTable | null>(() => {
  if (!table.value) return null
  return {
    headers: table.value.headers,
    rows: businessDimension.value && businessValue.value
      ? table.value.rows.filter(row => row[businessDimension.value] === businessValue.value)
      : table.value.rows
  }
})
const businessFilterLabel = computed(() => businessDimension.value
  ? `${businessDimension.value}：${businessValue.value || '全部'}`
  : '全部业务数据')
const filteredDetails = computed(() => {
  const source = scorecardData.value
  const dateRange = monthlyDateWindow.value
  const selectedColumns = selectedMeasures.value
  const headers = [
    ...(dateColumn.value ? [`日期（${dateColumn.value}）`] : []),
    ...selectedColumns.map(column => `指标值（${column}）`),
    ...(businessDimension.value ? [`业务维度（${businessDimension.value}）`] : [])
  ]
  if (!source || !dateRange || !dateColumn.value || selectedColumns.length === 0) {
    return { headers, rows: [] as string[][], dateRange }
  }

  const rows = source.rows.flatMap((row) => {
    const date = dateValue(row[dateColumn.value] ?? '')
    if (date === null) return []
    const normalizedDate = new Date(date).toISOString().slice(0, 10)
    if (normalizedDate < dateRange.dateFrom || normalizedDate > dateRange.dateTo) return []
    return [[
      row[dateColumn.value] ?? '',
      ...selectedColumns.map(column => row[column] ?? ''),
      ...(businessDimension.value ? [row[businessDimension.value] ?? ''] : [])
    ]]
  })
  return { headers, rows, dateRange }
})
const previewRows = computed(() => filteredDetails.value.rows.slice(0, 6))
const filteredDetailsEmptyMessage = computed(() => {
  if (!table.value) return ''
  if (!dateColumn.value) return '请先选择日期列以筛选和导出明细。'
  if (selectedMeasures.value.length === 0) return '请至少勾选一个数值指标以查看和导出明细。'
  if (!filteredDetails.value.dateRange) return '当前业务筛选条件下没有包含有效日期的明细。'
  if (filteredDetails.value.rows.length === 0) {
    const { dateFrom, dateTo } = filteredDetails.value.dateRange
    return `日期范围 ${dateFrom} 至 ${dateTo} 内没有符合业务筛选条件的明细。`
  }
  return ''
})
const metrics = computed(() => {
  const source = scorecardData.value
  if (!source || !dateColumn.value) return []
  return selectedMeasures.value.flatMap((column) => {
    const summary = summarizeMetric(source, dateColumn.value, column, aggregation.value, period.value)
    if (!summary) return []
    const trendDates = unsmoothedTrendDates(source, column)
    const chartTrend = movingAverageEnabled.value
      ? smoothedDailyTrend(source, column, movingAverageWindow.value as MovingAverageWindow)
      : summary.trend.map((point, index) => ({
        date: trendDates[index] ?? point.label,
        label: point.label,
        value: point.value,
        movingAverage: null,
        daysIncluded: 0
      }))
    return [{ column, summary, chartTrend }]
  })
})
const selectedBusinessEvent = computed(() => businessEvents.value.events.find(event => event.id === selectedEventId.value) ?? null)
const locatedBusinessEvent = computed(() => businessEvents.value.events.find(event => event.id === locatedEventId.value) ?? null)
const displayedMetrics = computed(() => metrics.value.map(metric => {
  const event = locatedBusinessEvent.value
  if (!event) return { ...metric, displayTrend: metric.chartTrend }
  const from = new Date(Date.parse(`${event.startDate}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  const to = new Date(Date.parse(`${event.endDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const focused = metric.chartTrend.filter(point => point.date >= from && point.date <= to)
  return { ...metric, displayTrend: focused.length ? focused : metric.chartTrend }
}))
const indexedTrendSeries = computed<IndexedTrendSeries[]>(() => {
  const source = scorecardData.value
  const window = monthlyDateWindow.value
  if (!source || !window || !dateColumn.value) return []

  const series = selectedMeasures.value.map((column) => {
    const daily = aggregation.value === 'average'
      ? aggregateDailyAverageTrend(source, column)
      : aggregateDailyTrend(source, dateColumn.value, column, aggregation.value)
    const visible = daily.filter(point => point.date >= window.dateFrom && point.date <= window.dateTo)
    return {
      id: column,
      label: column,
      unit: '',
      observations: visible
    }
  })
  const event = locatedBusinessEvent.value
  if (!event) return series
  const from = new Date(Date.parse(`${event.startDate}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  const to = new Date(Date.parse(`${event.endDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
  const focused = series.map(item => ({
    ...item,
    observations: item.observations.filter(point => point.date >= from && point.date <= to)
  }))
  return focused.some(item => item.observations.some(point => point.value !== null)) ? focused : series
})
const selectedTargetMetric = computed(() => metrics.value.find(metric => metric.column === selectedTargetColumn.value))
const selectedTargetAggregation = ref<MetricAggregation>('sum')
const selectedTargetValues = computed(() => {
  if (!scorecardData.value || !selectedTargetMetric.value) return null
  return calculateCsvTargetPeriodValues(scorecardData.value, dateColumn.value, selectedTargetMetric.value.column, selectedTargetAggregation.value as MetricAggregation)
})
const targetProgressViews = computed(() => metrics.value.flatMap(metric => {
  const goals = goalsFor(metric.column)
  if (!goals.length || !scorecardData.value) return []
  return goals.flatMap(goal => {
    const method = goal.aggregation ?? aggregation.value
    const values = calculateCsvTargetPeriodValues(scorecardData.value!, dateColumn.value, metric.column, method as MetricAggregation)
    if (!values) return []
    return [{
      metric,
      metricId: targetMetricId(metric.column),
      goal,
      progress: calculateGoalProgress(goal, values.values[goal.period], [], values.asOfDate),
      methodLabel: method === 'sum' ? '求和' : method === 'count' ? '计数' : '平均值'
    }]
  })
}))
const selectedMonthlyTarget = computed(() => monthlyTargetRecords.value.find(target =>
  target.metricId === targetMetricId(monthlyTargetColumn.value) && target.month === monthlyTargetMonth.value))
const monthlyDateWindow = computed(() => {
  const dates = (scorecardData.value?.rows ?? []).flatMap(row => {
    const date = dateValue(row[dateColumn.value] ?? '')
    return date === null ? [] : [date]
  })
  if (!dates.length) return null
  const end = Math.max(...dates)
  return {
    dateFrom: new Date(end - (period.value - 1) * 86_400_000).toISOString().slice(0, 10),
    dateTo: new Date(end).toISOString().slice(0, 10)
  }
})
const monthlyTargetProgress = computed(() => {
  if (!selectedMonthlyTarget.value || !scorecardData.value) return null
  const observations = scorecardData.value.rows.flatMap(row => {
    const date = dateValue(row[dateColumn.value] ?? '')
    const value = numericValue(row[monthlyTargetColumn.value] ?? '')
    return date === null || value === null ? [] : [{ date: new Date(date).toISOString().slice(0, 10), value }]
  })
  return calculateMonthlyTargetProgress(selectedMonthlyTarget.value, observations, monthlyDateWindow.value ?? {})
})
const monthlyFilterSummary = computed(() => {
  const dimension = businessDimension.value ? `${businessDimension.value}为${businessValue.value || '全部'}` : '全部业务数据'
  const window = monthlyDateWindow.value
  const dateRange = window ? `${window.dateFrom} 至 ${window.dateTo}` : '暂无有效日期'
  return `${monthlyTargetColumn.value || '所选指标'}求和 · 日期列${dateColumn.value} · 目标月份${monthlyTargetMonth.value} · ${dimension} · 最近 ${period.value} 天（${dateRange}）与目标月份的交集`
})
const monthlyTargetSnapshots = computed<SnapshotMonthlyTarget[]>(() => selectedMonthlyTarget.value && monthlyTargetProgress.value ? [{
  metricId: selectedMonthlyTarget.value.metricId,
  column: monthlyTargetColumn.value,
  aggregation: 'sum',
  progress: monthlyTargetProgress.value,
  filterSummary: monthlyFilterSummary.value
}] : [])
const canSaveMonthlyTarget = computed(() => selectedMeasures.value.includes(monthlyTargetColumn.value) &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(monthlyTargetMonth.value) && Number.isFinite(Number(monthlyTargetInput.value)) && Number(monthlyTargetInput.value) > 0)
const viewFilters = computed<DashboardFilters>(() => readOnlyShare.value?.view.filters ?? ({
  dateColumn: dateColumn.value,
  selectedMeasures: [...selectedMeasures.value],
  derivedMeasures: [...selectedDerivedMeasures.value],
  metricTargets: copyMetricTargets(metricTargets.value),
  chartTypes: { ...chartTypes.value },
  aggregation: aggregation.value,
  period: period.value,
  dimensionColumn: businessDimension.value,
  dimensionValue: businessValue.value,
  smoothingWindow: movingAverageWindow.value,
  missingDatePolicy: missingDatePolicy.value,
  ...(monthlyTargetColumn.value && /^\d{4}-(0[1-9]|1[0-2])$/.test(monthlyTargetMonth.value) ? { monthlyTarget: {
    metricColumn: monthlyTargetColumn.value,
    month: monthlyTargetMonth.value,
    dimensionColumn: businessDimension.value,
    dimensionValue: businessValue.value,
    ...(selectedMonthlyTarget.value ? { targetValue: selectedMonthlyTarget.value.target } : {})
  } } : {})
}))
const viewMetrics = computed(() => {
  if (readOnlyShare.value) return readOnlyShare.value.metrics
  const selected = new Set(selectedDerivedMeasures.value)
  return [...metrics.value, ...props.derivedMetrics.filter(metric => selected.has(metric.id ?? metric.column))]
})
const activeView = computed(() => savedViews.value.find(view => view.id === activeViewId.value) ?? null)
const viewList = computed(() => readOnlyShare.value ? [readOnlyShare.value.view] : savedViews.value)
const viewAnnotations = computed(() => readOnlyShare.value?.view.annotations ?? activeView.value?.annotations ?? draftAnnotations.value)
const displayedBusinessEvents = computed(() => readOnlyShare.value?.view.businessEvents ?? businessEvents.value)
const eventMetricOptions = computed(() => viewMetrics.value.map(metric => ({ id: metric.id ?? metric.column, label: metric.column })))

function updateBusinessEvents(state: BusinessEventState): void {
  businessEvents.value = normalizeBusinessEventState(state)
  if (activeViewId.value) {
    savedViews.value = savedViews.value.map(view => view.id === activeViewId.value
      ? { ...view, businessEvents: normalizeBusinessEventState(state), updatedAt: new Date().toISOString() }
      : view)
    persistViews()
  }
  shareUrl.value = ''
}

function locateBusinessEvent(event: BusinessEvent): void {
  selectedEventId.value = event.id
  locatedEventId.value = event.id
}

function updateMetricTarget(id: string, target: MetricTarget | null): void {
  const updated = { ...metricTargets.value }
  if (target) updated[id] = { ...target, name: target.name.trim() || '目标线' }
  else delete updated[id]
  metricTargets.value = updated
  shareUrl.value = ''
}

function updateChartType(id: string, type: MetricChartType): void {
  chartTypes.value = { ...chartTypes.value, [id]: type }
  shareUrl.value = ''
}

function setFilters(filters: DashboardFilters, reportInvalidPresetOptions = false): void {
  dateColumn.value = filters.dateColumn
  selectedMeasures.value = [...filters.selectedMeasures]
  selectedDerivedMeasures.value = [...(filters.derivedMeasures ?? [])]
  metricTargets.value = copyMetricTargets(filters.metricTargets ?? {})
  chartTypes.value = { ...(filters.chartTypes ?? {}) }
  aggregation.value = filters.aggregation
  period.value = filters.period
  movingAverageWindow.value = filters.smoothingWindow ?? 0
  missingDatePolicy.value = filters.missingDatePolicy ?? 'leave'
  const invalidOptions = restoreMonthlyTargetFilters(filters.monthlyTarget, filters.dimensionColumn, filters.dimensionValue)
  filterPresetInvalidMessage.value = reportInvalidPresetOptions && invalidOptions.length
    ? `筛选预设中的业务选项已失效：${invalidOptions.join('、')}。请使用现有筛选控件重新选择。`
    : ''
}

function restoreMonthlyTargetFilters(
  filters?: DashboardFilters['monthlyTarget'],
  requestedDimension = filters?.dimensionColumn,
  requestedDimensionValue = filters?.dimensionValue
): string[] {
  const availableDimensions = dimensionColumns.value
  const invalidOptions: string[] = []
  if (requestedDimension && !availableDimensions.includes(requestedDimension)) {
    invalidOptions.push(`维度“${requestedDimension}”`)
  }
  const dimension = requestedDimension === undefined
    ? availableDimensions[0] ?? ''
    : !requestedDimension ? ''
      : availableDimensions.includes(requestedDimension) ? requestedDimension : availableDimensions[0] ?? ''
  businessDimension.value = dimension
  const dimensionValuesForSelection = dimension
    ? [...new Set(table.value?.rows.map(row => row[dimension] ?? '').filter(Boolean))]
    : []
  if (requestedDimension && availableDimensions.includes(requestedDimension) && requestedDimensionValue && !dimensionValuesForSelection.includes(requestedDimensionValue)) {
    invalidOptions.push(`“${requestedDimension}”中的值“${requestedDimensionValue}”`)
  }
  const requestedValueIsApplicable = !requestedDimension || availableDimensions.includes(requestedDimension)
  businessValue.value = requestedValueIsApplicable && requestedDimensionValue && dimensionValuesForSelection.includes(requestedDimensionValue)
    ? requestedDimensionValue
    : ''

  const column = filters?.metricColumn && selectedMeasures.value.includes(filters.metricColumn)
    ? filters.metricColumn
    : selectedMeasures.value[0] ?? ''
  monthlyTargetColumn.value = column
  monthlyTargetMonth.value = filters?.month && /^\d{4}-(0[1-9]|1[0-2])$/.test(filters.month)
    ? filters.month
    : latestDataMonth()

  if (column && filters?.targetValue && Number.isFinite(filters.targetValue) && filters.targetValue > 0) {
    const metricId = targetMetricId(column)
    const existing = monthlyTargetRecords.value.find(target => target.metricId === metricId && target.month === monthlyTargetMonth.value)
    if (existing?.target !== filters.targetValue) {
      saveMonthlyTarget({ metricId, month: monthlyTargetMonth.value, target: filters.targetValue })
      monthlyTargetRecords.value = loadMonthlyTargets()
    }
  }

  const selected = monthlyTargetRecords.value.find(target =>
    target.metricId === targetMetricId(column) && target.month === monthlyTargetMonth.value)
  monthlyTargetInput.value = selected ? String(selected.target) : ''
  return invalidOptions
}

function clearFilterPresetInvalidWarning(): void {
  filterPresetInvalidMessage.value = ''
}

function latestDataMonth(): string {
  const dates = (table.value?.rows ?? []).flatMap(row => {
    const date = dateValue(row[dateColumn.value] ?? '')
    return date === null ? [] : [date]
  })
  if (!dates.length) return ''
  return new Date(Math.max(...dates)).toISOString().slice(0, 7)
}

function saveMonthlyTargetValue(): void {
  if (!canSaveMonthlyTarget.value) return
  try {
    saveMonthlyTarget({
      metricId: targetMetricId(monthlyTargetColumn.value),
      month: monthlyTargetMonth.value,
      target: Number(monthlyTargetInput.value)
    })
    monthlyTargetRecords.value = loadMonthlyTargets()
    monthlyTargetInput.value = String(selectedMonthlyTarget.value?.target ?? monthlyTargetInput.value)
    monthlyTargetStatus.value = `${monthlyTargetMonth.value} 的月度目标已保存。`
  } catch {
    monthlyTargetStatus.value = '无法保存月度目标，请检查浏览器本地存储空间。'
  }
}

function importCsv(text: string, name: string): void {
  const parsed = parseCsv(text)
  table.value = parsed
  segmentChangeMetric.value = ''
  periodComparisonOpen.value = false
  pivotTableOpen.value = false
  csvText.value = text
  fileName.value = name
  filterPresetSourceKey.value = makeFilterPresetSourceKey(name)
  filterPresets.value = listDashboardFilterPresets(filterPresetSourceKey.value)
  activeFilterPresetId.value = null
  filterPresetInvalidMessage.value = ''
  dateColumn.value = dateColumns(parsed)[0] ?? parsed.headers[0] ?? ''
  selectedMeasures.value = []
  metricTargets.value = {}
  chartTypes.value = {}
  restoreMonthlyTargetFilters()
  monthlyTargetStatus.value = ''
  errorMessage.value = ''
  activeViewId.value = null
  draftCards.value = []
  draftAnnotations.value = []
  businessEvents.value = { events: [], hidden: false }
  selectedEventId.value = null
  locatedEventId.value = null
  shareUrl.value = ''
}

function makeFilterPresetSourceKey(name: string): string {
  return name.trim() || 'csv'
}

function createFilterPreset(name: string): void {
  if (!filterPresetSourceKey.value) return
  try {
    const preset = createDashboardFilterPreset(filterPresetSourceKey.value, name, viewFilters.value)
    filterPresets.value = [preset, ...filterPresets.value.filter(item => item.id !== preset.id)]
    activeFilterPresetId.value = preset.id
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法保存筛选预设。'
  }
}

function selectFilterPreset(id: string): void {
  const preset = filterPresets.value.find(item => item.id === id)
  if (!preset) return
  activeFilterPresetId.value = id
  setFilters(preset.filters, true)
}

function renameFilterPreset(id: string, name: string): void {
  if (!filterPresetSourceKey.value) return
  try {
    const renamed = renameDashboardFilterPreset(filterPresetSourceKey.value, id, name)
    if (renamed) filterPresets.value = filterPresets.value.map(item => item.id === id ? renamed : item)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法重命名筛选预设。'
  }
}

function deleteFilterPreset(id: string): void {
  if (!filterPresetSourceKey.value) return
  if (!deleteDashboardFilterPreset(filterPresetSourceKey.value, id)) return
  filterPresets.value = filterPresets.value.filter(item => item.id !== id)
  if (activeFilterPresetId.value === id) activeFilterPresetId.value = null
}

function filtersMatch(left: DashboardFilters, right: DashboardFilters): boolean {
  const normalize = (filters: DashboardFilters) => ({
    dateColumn: filters.dateColumn,
    selectedMeasures: [...filters.selectedMeasures].sort(),
    derivedMeasures: [...(filters.derivedMeasures ?? [])].sort(),
    metricTargets: Object.entries(copyMetricTargets(filters.metricTargets ?? {})).sort(([left], [right]) => left.localeCompare(right)),
    chartTypes: Object.entries(filters.chartTypes ?? {}).sort(([left], [right]) => left.localeCompare(right)),
    aggregation: filters.aggregation,
    period: filters.period,
    dimensionColumn: filters.dimensionColumn ?? filters.monthlyTarget?.dimensionColumn ?? '',
    dimensionValue: filters.dimensionValue ?? filters.monthlyTarget?.dimensionValue ?? '',
    smoothingWindow: filters.smoothingWindow ?? 0,
    missingDatePolicy: filters.missingDatePolicy ?? 'leave',
    monthlyTarget: filters.monthlyTarget
      ? {
          metricColumn: filters.monthlyTarget.metricColumn,
          month: filters.monthlyTarget.month,
          dimensionColumn: filters.monthlyTarget.dimensionColumn,
          dimensionValue: filters.monthlyTarget.dimensionValue
        }
      : null
  })
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right))
}

function openMetricAnalysis(column: string): void {
  periodComparisonOpen.value = false
  segmentChangeMetric.value = column
  segmentChangeType.value = aggregation.value
}

function openCountAnalysis(): void {
  periodComparisonOpen.value = false
  segmentChangeMetric.value = '__record_count__'
  segmentChangeType.value = 'count'
}

function openPeriodComparison(): void {
  segmentChangeMetric.value = ''
  periodComparisonOpen.value = true
}

async function handleFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    importCsv(await file.text(), file.name)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '无法读取此 CSV 文件。'
    table.value = null
    csvText.value = ''
    fileName.value = ''
  }
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

function formatChange(value: number | null): string {
  if (value === null) return '无对比期数据'
  if (value === 0) return '较对比期持平 0.0%'
  return `较对比期${value > 0 ? '增长' : '下降'} ${value > 0 ? '+' : ''}${value.toFixed(1)}%`
}

function unsmoothedTrendDates(source: CsvTable, column: string): string[] {
  const dates = source.rows.flatMap(row => {
    const date = dateValue(row[dateColumn.value] ?? '')
    return date === null ? [] : [date]
  })
  if (!dates.length) return []
  const end = Math.max(...dates)
  const start = end - (period.value - 1) * 86_400_000
  return [...new Set(source.rows.flatMap(row => {
    const date = dateValue(row[dateColumn.value] ?? '')
    if (date === null || date < start || date > end || numericValue(row[column] ?? '') === null) return []
    const day = new Date(date).toISOString().slice(0, 10)
    return [period.value > 45 ? `${day.slice(0, 7)}-01` : day]
  }))].sort()
}

function aggregateDailyAverageTrend(source: CsvTable, column: string): DailyTrendPoint[] {
  const sums = aggregateDailyTrend(source, dateColumn.value, column, 'sum')
  const counts = new Map(aggregateDailyTrend(source, dateColumn.value, column, 'count')
    .map(point => [point.date, point.value]))
  return sums.map(point => {
    const count = counts.get(point.date)
    return { date: point.date, value: point.value !== null && count ? point.value / count : null }
  })
}

function smoothedDailyTrend(
  source: CsvTable,
  column: string,
  window: MovingAverageWindow
): ScorecardTrendPoint[] {
  const timestamps = source.rows.flatMap((row) => {
    const timestamp = dateValue(row[dateColumn.value] ?? '')
    return timestamp === null ? [] : [timestamp]
  })
  if (!timestamps.length) return []

  const firstDate = Math.min(...timestamps)
  const lastDate = Math.max(...timestamps)
  const visibleStart = Math.max(firstDate, lastDate - (period.value - 1) * 86_400_000)
  const calculationStart = Math.max(firstDate, visibleStart - (window - 1) * 86_400_000)
  const dailyValues = aggregateDailyTrend(source, dateColumn.value, column, aggregation.value as 'sum' | 'count')
  const byDate = new Map(dailyValues.map((point) => [point.date, point.value]))
  const daily: DailyTrendPoint[] = []
  for (let timestamp = calculationStart; timestamp <= lastDate; timestamp += 86_400_000) {
    const date = new Date(timestamp).toISOString().slice(0, 10)
    daily.push({ date, value: byDate.get(date) ?? null })
  }

  const smoothed = addMovingAverage(daily, window, missingDatePolicy.value)
    .filter((point) => Date.parse(`${point.date}T00:00:00Z`) >= visibleStart)
  if (!smoothed.some((point) => point.value !== null || point.movingAverage !== null)) return []
  return smoothed.map((point) => ({
    ...point,
    label: new Date(`${point.date}T00:00:00Z`).toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC'
    })
  }))
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

function targetMetricId(column: string): string {
  return `csv:${fileName.value}:${column}`
}

function goalsFor(column: string): MetricGoal[] {
  const metricId = targetMetricId(column)
  return metricGoals.value.filter(goal => goal.metricId === metricId)
}

async function openTarget(column: string): Promise<void> {
  selectedTargetColumn.value = column
  selectedTargetAggregation.value = goalsFor(column).find(goal => goal.aggregation)?.aggregation ?? aggregation.value
  await nextTick()
  if (targetDialog.value && !targetDialog.value.open) targetDialog.value.showModal()
}

function closeTarget(): void {
  if (targetDialog.value?.open) targetDialog.value.close()
}

function saveTarget(goal: MetricGoal): void {
  const metricGoalsForColumn = goalsFor(selectedTargetColumn.value)
  for (const existing of metricGoalsForColumn.filter(item => item.period !== goal.period)) {
    saveMetricGoal({ ...existing, aggregation: selectedTargetAggregation.value })
  }
  saveMetricGoal({ ...goal, aggregation: selectedTargetAggregation.value })
  metricGoals.value = loadMetricGoals()
}

function currentScalePosition(current: number, target: number): number {
  const padding = Math.max(Math.abs(current - target) * 0.15, Math.max(Math.abs(current), Math.abs(target), 1) * 0.08)
  const minimum = Math.min(current, target) - padding
  const maximum = Math.max(current, target) + padding
  return 8 + (current - minimum) / (maximum - minimum) * 84
}

function targetScalePosition(current: number | null, target: number): number {
  return current === null ? 50 : currentScalePosition(target, current)
}

function describeTargetGap(item: (typeof targetProgressViews.value)[number]): string {
  const { current, gap } = item.progress
  if (current === null) return '暂无本期数据，无法计算与目标的差距。'
  if (item.goal.direction === 'decrease') {
    if (gap > 0) return `超过上限 ${formatValue(gap)}`
    if (gap < 0) return `已低于上限 ${formatValue(Math.abs(gap))}`
    return '已达到降低目标。'
  }
  if (gap > 0) return `还差 ${formatValue(gap)}`
  if (gap < 0) return `超额完成 ${formatValue(Math.abs(gap))}`
  return '已达到目标。'
}

function changeClass(value: number | null): string {
  if (value === null) return 'is-neutral'
  return value >= 0 ? 'is-positive' : 'is-negative'
}

function persistViews(): void {
  if (suppressPresentationPersistence.value) return
  try {
    localStorage.setItem(viewStorageKey, JSON.stringify(savedViews.value))
  } catch {
    saveStatus.value = '无法在本地保存仪表盘视图。'
  }
}

function saveView(name: string): void {
  if (!viewMetrics.value.length) return
  const view = createDashboardView({
    name,
    filters: viewFilters.value,
    cards: draftCards.value.length ? draftCards.value : defaultCards([...selectedMeasures.value, ...selectedDerivedMeasures.value]),
    annotations: draftAnnotations.value,
    businessEvents: businessEvents.value
  })
  savedViews.value = [view, ...savedViews.value]
  activeViewId.value = view.id
  draftAnnotations.value = []
  draftCards.value = view.cards
  shareUrl.value = ''
  persistViews()
}

function selectView(id: string): void {
  const view = savedViews.value.find(item => item.id === id)
  if (!view) return
  activeViewId.value = id
  draftCards.value = view.cards
  draftAnnotations.value = []
  shareUrl.value = ''
  businessEvents.value = normalizeBusinessEventState(view.businessEvents)
  selectedEventId.value = null
  locatedEventId.value = null
  setFilters(view.filters)
}

function renameView(id: string, name: string): void {
  savedViews.value = savedViews.value.map(view => view.id === id
    ? { ...view, name: name.trim(), updatedAt: new Date().toISOString() }
    : view)
  shareUrl.value = ''
  persistViews()
}

function duplicateView(id: string): void {
  const original = savedViews.value.find(view => view.id === id)
  if (!original) return
  const copy = duplicateDashboardView(original)
  savedViews.value = [copy, ...savedViews.value]
  activeViewId.value = copy.id
  draftCards.value = copy.cards
  shareUrl.value = ''
  businessEvents.value = normalizeBusinessEventState(copy.businessEvents)
  selectedEventId.value = null
  locatedEventId.value = null
  setFilters(copy.filters)
  persistViews()
}

function deleteView(id: string): void {
  savedViews.value = savedViews.value.filter(view => view.id !== id)
  if (activeViewId.value === id) {
    activeViewId.value = null
    draftCards.value = []
    draftAnnotations.value = []
  }
  shareUrl.value = ''
  persistViews()
}

function updateViewLayout(cards: DashboardCard[]): void {
  if (!activeViewId.value) {
    draftCards.value = cards
    return
  }
  savedViews.value = savedViews.value.map(view => view.id === activeViewId.value
    ? { ...view, cards: cards.map(card => ({ ...card })), updatedAt: new Date().toISOString() }
    : view)
  draftCards.value = cards
  shareUrl.value = ''
  persistViews()
}

function addViewAnnotation(note: string): void {
  const text = note.trim()
  if (!text) return
  if (!activeViewId.value) {
    draftAnnotations.value = [...draftAnnotations.value, text]
    return
  }
  savedViews.value = savedViews.value.map(view => view.id === activeViewId.value
    ? { ...view, annotations: [...view.annotations, text], updatedAt: new Date().toISOString() }
    : view)
  shareUrl.value = ''
  persistViews()
}

function currentShare(): DashboardShare | null {
  if (readOnlyShare.value) return readOnlyShare.value
  const view = activeView.value
  if (!view) return null
  return {
    view: { ...view, filters: viewFilters.value, cards: [...view.cards], businessEvents: normalizeBusinessEventState(businessEvents.value) },
    sourceName: fileName.value,
    metrics: viewMetrics.value
  }
}

async function shareView(): Promise<void> {
  const share = currentShare()
  if (!share) return
  const url = `${window.location.origin}${window.location.pathname}${window.location.search}${serializeDashboardView(share)}`
  shareUrl.value = url
  try {
    await navigator.clipboard?.writeText(url)
  } catch {
    // The URL stays visible and can be copied manually.
  }
}

function exportViewHtml(): void {
  const share = currentShare()
  if (!share) return
  const html = buildDashboardViewHtml(share, monthlyTargetSnapshots.value)
  const blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = `${safeFilename(share.view.name)}-dashboard.html`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000)
}

function metricTargetProgress(metric: SnapshotMetric) {
  const target = metricTargets.value[metric.id ?? metric.column]
  return target ? metricTargetDescription(target, metric.chartTrend?.map(point => point.value) ?? metric.summary.trend.map(point => point.value), formatValue) : null
}

function chartScale(points: ScorecardTrendPoint[], id: string) {
  const values = points.flatMap(({ value, movingAverage }) => [value, movingAverage])
    .filter((value): value is number => value !== null && Number.isFinite(value))
  const target = metricTargets.value[id]
  if (target || chartTypes.value[id] === 'bar') return metricTargetScale(values, target, chartTypes.value[id] === 'bar')
  const low = values.length ? Math.min(...values) : 0
  const high = values.length ? Math.max(...values) : 1
  const spread = high - low || Math.abs(high) || 1
  return { low, high, y: (value: number) => 176 - ((value - low) / spread) * 136 }
}

function chartBarWidth(points: ScorecardTrendPoint[]): number {
  return Math.min(36, Math.max(1, 580 / Math.max(points.length, 1) * 0.7))
}

function chartCoordinates(points: ScorecardTrendPoint[], id: string): Array<{ x: number; rawY: number | null; averageY: number | null }> {
  const scale = chartScale(points, id)
  return points.map((point, index) => ({
    x: chartTypes.value[id] === 'bar' ? 30 + (index + 0.5) * 580 / points.length : points.length === 1 ? 320 : 30 + (index / (points.length - 1)) * 580,
    rawY: point.value === null || !Number.isFinite(point.value) ? null : scale.y(point.value),
    averageY: point.movingAverage === null || !Number.isFinite(point.movingAverage) ? null : scale.y(point.movingAverage)
  }))
}

function chartCoordinateFor(points: ScorecardTrendPoint[], date: string, id: string) {
  const index = points.findIndex((point) => point.date === date)
  return index === -1 ? undefined : chartCoordinates(points, id)[index]
}

function eventPoints(points: ScorecardTrendPoint[], id: string): BusinessEventPoint[] {
  const coordinates = chartCoordinates(points, id)
  return points.map((point, index) => ({ date: point.date, x: coordinates[index]!.x }))
}

function chartPath(points: ScorecardTrendPoint[], series: 'value' | 'movingAverage', id: string): string {
  const coordinates = chartCoordinates(points, id)
  let open = false
  return coordinates.flatMap((coordinate) => {
    const y = series === 'value' ? coordinate.rawY : coordinate.averageY
    if (y === null) {
      open = false
      return []
    }
    const command = `${open ? 'L' : 'M'}${coordinate.x},${y}`
    open = true
    return [command]
  }).join(' ')
}

function chartTooltip(point: ScorecardTrendPoint): string {
  const original = point.value === null ? '缺失' : formatValue(point.value)
  if (!movingAverageEnabled.value) return `${point.date} · 原值：${original}`
  const average = point.movingAverage === null ? '暂无' : formatValue(point.movingAverage)
  return `${point.date} · 原值：${original} · ${movingAverageWindow.value} 日移动平均：${average} · 参与计算：${point.daysIncluded} 天`
}

function exportSnapshot(): void {
  if (!metrics.value.length) return
  const title = fileName.value.replace(/\.csv$/i, '') || 'CSV scorecards'
  const goals = targetProgressViews.value.map(item => ({
    metricId: item.metricId,
    column: item.metric.column,
    period: item.goal.period,
    target: item.goal.target,
    direction: item.goal.direction,
    current: item.progress.current,
    gap: item.progress.gap,
    reached: item.progress.reached,
    completionPercent: item.progress.completionPercent,
    periodStart: item.progress.periodStart,
    periodEnd: item.progress.periodEnd,
    aggregation: item.goal.aggregation ?? aggregation.value
  }))
  const smoothing: ScorecardSmoothing = {
    window: movingAverageEnabled.value ? movingAverageWindow.value : 0,
    missingDatePolicy: missingDatePolicy.value
  }
  const html = buildScorecardSnapshot(title, fileName.value, aggregation.value, metrics.value, goals, monthlyTargetSnapshots.value, businessEvents.value, smoothing, { metricTargets: metricTargets.value, chartTypes: chartTypes.value })
  const blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = `${safeFilename(title)}-scorecards.html`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000)
}

async function exportChartImage(event: MouseEvent, metric: typeof displayedMetrics.value[number]): Promise<void> {
  const chart = (event.currentTarget as HTMLElement).closest('.trend-card')?.querySelector('svg')
  if (!chart) return

  const window = monthlyDateWindow.value
  const timeRange = window ? `${window.dateFrom} 至 ${window.dateTo}` : '当前范围'
  const dimension = businessDimension.value ? `${businessDimension.value}：${businessValue.value || '全部'}` : '全部业务数据'
  const monthly = period.value > 45 && !movingAverageEnabled.value
  const filters = [
    `日期列：${dateColumn.value}`,
    `最近 ${period.value} 天`,
    `聚合方式：${aggregationLabel.value}（按${monthly ? '月' : '日'}）`,
    dimension
  ]
  if (movingAverageEnabled.value) {
    filters.push(`实线：原始每日${aggregationLabel.value}；黄色虚线：${movingAverageWindow.value} 日移动平均`)
    filters.push(`缺失日期：${missingDatePolicy.value === 'zero' ? '补零' : '留空'}`)
  } else {
    filters.push('移动平均：未启用')
  }
  if (locatedBusinessEvent.value) {
    const first = metric.displayTrend[0]?.date ?? ''
    const last = metric.displayTrend.at(-1)?.date ?? ''
    const formatPoint = (date: string) => monthly ? date.slice(0, 7) : date
    filters.push(`事件定位：${locatedBusinessEvent.value.title}；图中数据点：${formatPoint(first)} 至 ${formatPoint(last)}`)
  }

  chartImageError.value = ''
  try {
    await downloadChartImage(chart, { title: metric.column, timeRange, filters })
  } catch {
    chartImageError.value = '图片下载失败，请重试。'
  }
}

function exportTrendCsv(): void {
  if (!metrics.value.length) return
  const policyLabel = missingDatePolicy.value === 'zero' ? '补零' : '留空'
  const windowLabel = movingAverageEnabled.value ? `${movingAverageWindow.value} 日` : '未启用'
  const rows: Array<Array<string | number>> = [[
    '日期', '指标', '指标算法', '原始值', '移动平均窗口', '缺失日期口径', '移动平均值', '参与计算天数'
  ]]
  for (const metric of metrics.value) {
    for (const point of metric.chartTrend) {
      rows.push([
        point.date,
        metric.column,
        aggregationLabel.value,
        point.value ?? '',
        windowLabel,
        policyLabel,
        movingAverageEnabled.value ? point.movingAverage ?? '' : '',
        movingAverageEnabled.value ? point.daysIncluded : ''
      ])
    }
  }
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`
  const blobUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = `${safeFilename(fileName.value.replace(/\.csv$/i, '') || 'csv-scorecards')}-trend.csv`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000)
}

function exportFilteredDetailsCsv(): void {
  const { headers, rows: detailRows, dateRange } = filteredDetails.value
  if (!dateRange || detailRows.length === 0) return

  const rows: Array<Array<string | number>> = [headers, ...detailRows]
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`
  const blobUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = `${safeFilename(fileName.value.replace(/\.csv$/i, '') || 'csv-scorecards')}-filtered-details.csv`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000)
  detailExportStatus.value = `已下载 ${detailRows.length} 行筛选明细（${dateRange.dateFrom} 至 ${dateRange.dateTo}）。`
}

function safeFilename(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'csv-dashboard'
}

function persistDashboard(): void {
  if (suppressPresentationPersistence.value || !csvText.value || !table.value) return
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      version: 1,
      csvText: csvText.value,
      fileName: fileName.value,
      dateColumn: dateColumn.value,
      selectedMeasures: selectedMeasures.value,
      selectedDerivedMeasures: selectedDerivedMeasures.value,
      metricTargets: metricTargets.value,
      chartTypes: chartTypes.value,
      aggregation: aggregation.value,
      period: period.value,
      movingAverageWindow: movingAverageWindow.value,
      missingDatePolicy: missingDatePolicy.value,
      activeFilterPresetId: activeFilterPresetId.value,
      businessEvents: businessEvents.value,
      monthlyTarget: {
        metricColumn: monthlyTargetColumn.value,
        month: monthlyTargetMonth.value,
        dimensionColumn: businessDimension.value,
        dimensionValue: businessValue.value
      },
      monthlyTargetInput: monthlyTargetInput.value
    }))
    saveStatus.value = '已保存在此设备。'
  } catch {
    saveStatus.value = '无法在本地保存数据。'
  }
}

async function restoreDashboard(): Promise<void> {
  try {
    const saved = localStorage.getItem(storageKey)
    if (!saved) return
    const settings = JSON.parse(saved) as {
      version?: number
      csvText?: string
      fileName?: string
      dateColumn?: string
      selectedMeasures?: string[]
      selectedDerivedMeasures?: string[]
      metricTargets?: Record<string, MetricTarget>
      chartTypes?: Record<string, MetricChartType>
      aggregation?: Aggregation
      period?: ReportingPeriod
      movingAverageWindow?: 0 | 7 | 30
      missingDatePolicy?: MissingDatePolicy
      activeFilterPresetId?: string | null
      businessEvents?: BusinessEventState
      monthlyTarget?: DashboardFilters['monthlyTarget']
      monthlyTargetInput?: string
    }
    if (settings.version !== 1 || typeof settings.csvText !== 'string') return
    importCsv(settings.csvText, settings.fileName ?? 'saved-dashboard.csv')
    if (table.value?.headers.includes(settings.dateColumn ?? '')) dateColumn.value = settings.dateColumn!
    const availableMeasures = measureColumns.value
    selectedMeasures.value = (settings.selectedMeasures ?? []).filter((column) => availableMeasures.includes(column))
    const availableDerivedMeasures = new Set(props.derivedMetrics.map(metric => metric.id ?? metric.column))
    selectedDerivedMeasures.value = (settings.selectedDerivedMeasures ?? []).filter(id => availableDerivedMeasures.has(id))
    metricTargets.value = isMetricTargetMap(settings.metricTargets) ? copyMetricTargets(settings.metricTargets) : {}
    chartTypes.value = isMetricChartTypeMap(settings.chartTypes) ? { ...settings.chartTypes } : {}
    if (settings.aggregation === 'average' || settings.aggregation === 'sum' || settings.aggregation === 'count') aggregation.value = settings.aggregation
    if (settings.period === 7 || settings.period === 30 || settings.period === 90) period.value = settings.period
    if (settings.movingAverageWindow === 0 || settings.movingAverageWindow === 7 || settings.movingAverageWindow === 30) movingAverageWindow.value = settings.movingAverageWindow
    if (settings.missingDatePolicy === 'leave' || settings.missingDatePolicy === 'zero') missingDatePolicy.value = settings.missingDatePolicy
    businessEvents.value = normalizeBusinessEventState(settings.businessEvents)
    restoreMonthlyTargetFilters(settings.monthlyTarget)
    await nextTick()
    if (typeof settings.monthlyTargetInput === 'string') monthlyTargetInput.value = settings.monthlyTargetInput
    activeFilterPresetId.value = filterPresets.value.some(preset => preset.id === settings.activeFilterPresetId)
      ? settings.activeFilterPresetId ?? null
      : null
    saveStatus.value = '已从此设备恢复。'
  } catch {
    saveStatus.value = '无法读取已保存的仪表盘。'
  }
}

function restoreViews(): void {
  try {
    const saved = localStorage.getItem(viewStorageKey)
    if (!saved) return
    const parsed = JSON.parse(saved) as DashboardView[]
    if (Array.isArray(parsed)) savedViews.value = parsed
  } catch {
    saveStatus.value = '无法读取已保存的仪表盘视图。'
  }
}

watch([
  csvText,
  dateColumn,
  selectedMeasures,
  selectedDerivedMeasures,
  metricTargets,
  chartTypes,
  aggregation,
  period,
  movingAverageWindow,
  missingDatePolicy,
  activeFilterPresetId,
  businessEvents,
  monthlyTargetColumn,
  monthlyTargetMonth,
  monthlyTargetInput,
  businessDimension,
  businessValue
], persistDashboard, { deep: true })
watch([monthlyTargetColumn, monthlyTargetMonth], () => {
  const target = selectedMonthlyTarget.value
  monthlyTargetInput.value = target ? String(target.target) : ''
  monthlyTargetStatus.value = ''
})
watch(selectedMeasures, (columns) => {
  if (!columns.includes(monthlyTargetColumn.value)) monthlyTargetColumn.value = columns[0] ?? ''
})
watch(businessDimension, () => {
  if (businessValue.value && !dimensionValues.value.includes(businessValue.value)) businessValue.value = ''
})
watch(dateColumn, () => {
  selectedMeasures.value = selectedMeasures.value.filter((column) => measureColumns.value.includes(column))
})
watch([csvText, dateColumn, selectedMeasures, period, businessDimension, businessValue], () => {
  detailExportStatus.value = ''
}, { deep: true })

watch([aggregation, selectedMeasures], () => {
  if (aggregation.value !== 'sum' || !selectedMeasures.value.includes(segmentChangeMetric.value)) {
    segmentChangeMetric.value = ''
  }
})

watch([
  dateColumn,
  selectedMeasures,
  selectedDerivedMeasures,
  metricTargets,
  chartTypes,
  aggregation,
  period,
  movingAverageWindow,
  missingDatePolicy,
  businessDimension,
  businessValue,
  monthlyTargetColumn,
  monthlyTargetMonth,
  monthlyTargetRecords
], () => {
  if (suppressPresentationPersistence.value) return
  const view = activeView.value
  if (!view || readOnlyShare.value) return
  const cards = syncDashboardCards(view.cards, [...viewFilters.value.selectedMeasures, ...(viewFilters.value.derivedMeasures ?? [])])
  savedViews.value = savedViews.value.map(item => item.id === view.id
    ? { ...item, filters: viewFilters.value, cards, updatedAt: new Date().toISOString() }
    : item)
  draftCards.value = cards
  shareUrl.value = ''
  persistViews()
}, { deep: true })
watch(viewFilters, filters => {
  if (!activeFilterPresetId.value) return
  const preset = filterPresets.value.find(item => item.id === activeFilterPresetId.value)
  if (!preset || !filtersMatch(preset.filters, filters)) activeFilterPresetId.value = null
}, { deep: true })

onMounted(restoreViews)
onMounted(restoreDashboard)

async function handlePresentationChange(active: boolean): Promise<void> {
  const sequence = ++presentationChangeSequence
  if (active) {
    if (!presentationSnapshot.value) {
      const filters = viewFilters.value
      presentationSnapshot.value = {
        activeViewId: activeViewId.value,
        filters: {
          ...filters,
          selectedMeasures: [...filters.selectedMeasures],
          derivedMeasures: [...(filters.derivedMeasures ?? [])],
          metricTargets: copyMetricTargets(filters.metricTargets ?? {}),
          chartTypes: { ...(filters.chartTypes ?? {}) },
          ...(filters.monthlyTarget ? { monthlyTarget: { ...filters.monthlyTarget } } : {})
        },
        monthlyTargetColumn: monthlyTargetColumn.value,
        monthlyTargetMonth: monthlyTargetMonth.value,
        monthlyTargetInput: monthlyTargetInput.value,
        activeFilterPresetId: activeFilterPresetId.value,
        draftCards: draftCards.value.map(card => ({ ...card })),
        draftAnnotations: [...draftAnnotations.value],
        businessEvents: normalizeBusinessEventState(businessEvents.value),
        selectedEventId: selectedEventId.value,
        locatedEventId: locatedEventId.value,
        shareUrl: shareUrl.value,
        segmentChangeMetric: segmentChangeMetric.value
      }
    }
    suppressPresentationPersistence.value = true
    return
  }

  const snapshot = presentationSnapshot.value
  if (!snapshot) {
    suppressPresentationPersistence.value = false
    return
  }

  activeViewId.value = snapshot.activeViewId
  setFilters(snapshot.filters)
  monthlyTargetColumn.value = snapshot.monthlyTargetColumn
  monthlyTargetMonth.value = snapshot.monthlyTargetMonth
  monthlyTargetInput.value = snapshot.monthlyTargetInput
  activeFilterPresetId.value = snapshot.activeFilterPresetId
  draftCards.value = snapshot.draftCards.map(card => ({ ...card }))
  draftAnnotations.value = [...snapshot.draftAnnotations]
  businessEvents.value = normalizeBusinessEventState(snapshot.businessEvents)
  selectedEventId.value = snapshot.selectedEventId
  locatedEventId.value = snapshot.locatedEventId
  shareUrl.value = snapshot.shareUrl
  segmentChangeMetric.value = snapshot.segmentChangeMetric

  await nextTick()
  if (sequence !== presentationChangeSequence) return

  // Filter watchers can normalize dependent draft fields. Restore the captured values after they settle.
  setFilters(snapshot.filters)
  monthlyTargetColumn.value = snapshot.monthlyTargetColumn
  monthlyTargetMonth.value = snapshot.monthlyTargetMonth
  monthlyTargetInput.value = snapshot.monthlyTargetInput
  activeFilterPresetId.value = snapshot.activeFilterPresetId
  segmentChangeMetric.value = snapshot.segmentChangeMetric

  await nextTick()
  if (sequence !== presentationChangeSequence) return
  presentationSnapshot.value = null
  suppressPresentationPersistence.value = false
}

</script>

<style scoped>
.csv-scorecards {
  --csv-bg: var(--bg-canvas, #050a15);
  --csv-panel: var(--bg-panel, rgba(13, 23, 42, 0.92));
  --csv-panel-raised: var(--bg-panel-elevated, #13203a);
  --csv-border: var(--border-panel, rgba(56, 189, 248, 0.2));
  --csv-text: var(--text-primary, #f8fafc);
  --csv-soft: var(--text-secondary, #cbd5e1);
  --csv-muted: var(--text-muted, #7c90ab);
  --csv-accent: var(--accent-primary, #22d3ee);
  --csv-accent-alt: var(--accent-secondary, #818cf8);
  width: 100%;
  min-height: 100vh;
  overflow: auto;
  padding: 24px clamp(18px, 3.6vw, 56px) 48px;
  color: var(--csv-text);
  background: var(--bg-stage-radial, none), var(--csv-bg);
}

.scorecards-header,
.header-actions,
.section-heading,
.metric-card-heading,
.period-summary,
.period-summary > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.scorecards-header {
  max-width: 1600px;
  min-height: 70px;
  margin: 0 auto 22px;
  gap: 24px;
}

:global(html.dashboard-display-mode .scorecards-header) {
  display: none;
}

.back-button,
.primary-button,
.upload-button {
  border: 1px solid var(--csv-border);
  border-radius: 9px;
  color: var(--csv-text);
  background: var(--csv-panel);
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
}

.primary-button,
.upload-button {
  border-color: transparent;
  color: #05121d;
  background: var(--csv-accent);
}

.primary-button:disabled { cursor: not-allowed; opacity: 0.45; }
.back-button:hover { border-color: var(--csv-accent); }
.heading { flex: 1; }
.heading h1 { margin: 2px 0; font-size: 25px; letter-spacing: -0.03em; }
.eyebrow { margin: 0 0 5px; color: var(--csv-accent); font-size: 10px; font-weight: 750; letter-spacing: 0.14em; text-transform: uppercase; }
.save-status { margin: 0; color: var(--csv-muted); font-size: 12px; }
.detail-export-status { margin: 0; color: var(--csv-muted); font-size: 12px; }
.header-actions { gap: 16px; }
.scorecards-content { display: grid; gap: 16px; max-width: 1600px; margin: auto; }
.setup-panel,
.derived-measures-panel,
.configuration-panel,
.monthly-target-panel,
.contribution-entry,
.data-preview,
.metric-card,
.trend-card,
.empty-metrics,
.period-summary {
  border: 1px solid var(--csv-border);
  border-radius: 14px;
  background: var(--csv-panel);
  box-shadow: var(--shadow-panel, 0 14px 34px -12px rgba(2, 6, 23, 0.72));
}
.derived-measures-panel { display:flex; align-items:center; flex-wrap:wrap; gap:12px 20px; padding:14px 18px; }
.derived-measures-panel > div { min-width:240px; margin-right:auto; }
.derived-measures-panel h2 { margin:0; font-size:14px; }

.setup-panel { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 16px 28px; padding: 22px 24px; }
.upload-copy h2 { margin: 3px 0 7px; font-size: 17px; }
.upload-copy > p:last-child { margin: 0; color: var(--csv-muted); font-size: 13px; }
.upload-actions { display: flex; align-items: center; gap: 14px; }
.upload-actions input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.upload-button:hover { filter: brightness(1.08); }
.sample-link { color: var(--csv-soft); font-size: 12px; text-underline-offset: 3px; }
.sample-link:hover { color: var(--csv-accent); }
.file-name,.error-message { grid-column: 1 / -1; margin: 0; font-size: 12px; }
.file-name { color: var(--csv-accent); }
.error-message { color: var(--accent-danger, #fb7185); }

.configuration-panel { display: grid; grid-template-columns: minmax(140px, 190px) minmax(120px, 160px) minmax(150px, 180px) minmax(300px, 1fr); align-items: start; gap: 18px; padding: 18px 20px; }
.monthly-target-panel { display: grid; gap: 12px; padding: 18px 20px; }
.monthly-target-panel .section-heading { margin-bottom: 0; }
.monthly-target-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr)); align-items: end; gap: 14px; }
.monthly-target-form .primary-button { min-height: 37px; }
.contribution-entry { display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 16px 20px; }
.contribution-entry h2 { margin: 2px 0 5px; font-size: 14px; }
.contribution-entry p:last-child { margin: 0; color: var(--csv-muted); font-size: 12px; }
.contribution-entry .metric-detail-button { margin: 0; white-space: nowrap; }
.analysis-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.config-field { display: grid; gap: 8px; min-width: 0; }
.config-field > label,.field-label { color: var(--csv-muted); font-size: 11px; font-weight: 650; }
.config-field select,.config-field input { width: 100%; min-width: 0; border: 1px solid var(--csv-border); border-radius: 8px; padding: 9px 10px; color: var(--csv-text); background: var(--csv-panel-raised); font: inherit; font-size: 12px; }
.config-field input[type="number"] { font-variant-numeric: tabular-nums; }
.measure-list { display: flex; flex-wrap: wrap; gap: 8px; }
.measure-option { display: inline-flex; align-items: center; gap: 7px; max-width: 100%; padding: 7px 9px; border: 1px solid var(--csv-border); border-radius: 8px; color: var(--csv-soft); background: var(--csv-panel-raised); font-size: 11px; cursor: pointer; }
.measure-option input { width: 13px; height: 13px; margin: 0; accent-color: var(--csv-accent); }
.measure-option span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.field-hint { margin: 0; color: var(--csv-muted); font-size: 12px; }
.monthly-target-values { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); gap: 12px; }
.monthly-target-values > div { display: grid; gap: 5px; padding: 12px; border: 1px solid var(--csv-border); border-radius: 9px; background: var(--csv-panel-raised); }
.monthly-target-values span,.monthly-target-cutoff { color: var(--csv-muted); font-size: 11px; }
.monthly-target-values strong { font-size: 19px; font-variant-numeric: tabular-nums; }
.monthly-target-cutoff,.monthly-target-gap { margin: 0; }
.monthly-target-gap { color: var(--csv-soft); font-size: 12px; font-weight: 650; }
.monthly-target-gap.is-positive { color: var(--accent-success, #34d399); }

.data-preview { padding: 16px 18px 12px; }
.section-heading { gap: 12px; margin-bottom: 12px; }
.section-heading h2 { margin: 0; font-size: 14px; }
.section-heading > span { color: var(--csv-muted); font-size: 11px; }
.table-scroll { overflow: auto; }
table { width: 100%; border-collapse: collapse; font-size: 11px; text-align: left; }
th,td { max-width: 240px; padding: 8px 10px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border-top: 1px solid var(--grid-line, rgba(148, 163, 184, 0.12)); }
th { color: var(--csv-accent); font-size: 10px; font-weight: 700; }
td { color: var(--csv-soft); }

.period-summary { gap: 24px; padding: 14px 18px; }
.period-summary > div { flex: 1; align-items: start; flex-direction: column; gap: 5px; }
.period-label { color: var(--csv-muted); font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.period-summary strong { color: var(--csv-soft); font-size: 12px; font-weight: 600; }
.scorecard-grid,.trend-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 270px), 1fr)); gap: 14px; }
.metric-card { min-height: 184px; padding: 18px; }
.metric-card-heading h2 { margin: 0; font-size: 13px; font-weight: 650; color: var(--csv-soft); }
.aggregation-tag { border: 1px solid var(--csv-border); border-radius: 5px; padding: 4px 6px; color: var(--csv-muted); font: 700 9px ui-monospace, monospace; letter-spacing: 0.04em; }
.metric-value { margin: 17px 0 5px; overflow: hidden; font-size: clamp(26px, 3vw, 35px); font-weight: 740; letter-spacing: -0.045em; text-overflow: ellipsis; white-space: nowrap; }
.metric-change { margin: 0 0 15px; font-size: 11px; font-weight: 650; }
.is-positive { color: var(--accent-success, #34d399); }
.is-negative { color: var(--accent-danger, #fb7185); }
.is-neutral { color: var(--csv-muted); }
.metric-comparison { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding-top: 10px; border-top: 1px solid var(--grid-line, rgba(148, 163, 184, 0.12)); color: var(--csv-muted); font-size: 10px; }
.metric-comparison strong { color: var(--csv-soft); font-size: 12px; }
.metric-target-progress { display: grid; gap: 5px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--csv-border); color: var(--csv-soft); font-size: 11px; }
.metric-target-progress span { color: var(--csv-muted); }
.metric-target-progress.target-met strong,.metric-target-progress.target-at strong { color: var(--accent-success, #34d399); }
.metric-target-progress.target-missed strong { color: var(--accent-warning, #fbbf24); }
.metric-detail-button { margin-top: 12px; border: 1px solid var(--csv-border); border-radius: 7px; padding: 7px 10px; color: var(--csv-accent); background: var(--csv-panel-raised); font: inherit; font-size: 11px; font-weight: 650; cursor: pointer; }
.trend-card { min-width: 0; padding: 17px 18px 12px; }
.trend-heading { margin-bottom: 4px; }
.trend-heading h2 { font-size: 13px; }
.trend-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; }
.trend-actions span { color: var(--csv-muted); font-size: 11px; }
.trend-actions select { border: 1px solid var(--csv-border); border-radius: 6px; padding: 6px; color: var(--csv-text); background: var(--csv-panel-raised); font: inherit; font-size: 11px; }
.trend-download { border: 1px solid var(--csv-border); border-radius: 7px; padding: 6px 8px; color: var(--csv-text); background: var(--csv-panel-raised); font: inherit; font-size: 11px; cursor: pointer; }
.trend-download:hover { border-color: var(--csv-accent); }
.trend-download:disabled { cursor: not-allowed; opacity: .45; }
.trend-card svg { display: block; width: 100%; height: auto; overflow: visible; }
.chart-grid-line { stroke: var(--grid-line, rgba(148, 163, 184, 0.12)); stroke-width: 1; }
.chart-series { fill: none; stroke: var(--csv-accent); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.chart-bar { fill: var(--csv-accent); }
.chart-target-line { stroke: var(--accent-warning, #fbbf24); stroke-width: 2; stroke-dasharray: 8 5; }
.chart-target-label { fill: var(--accent-warning, #fbbf24); font-size: 11px; font-weight: 650; paint-order: stroke; stroke: var(--csv-bg); stroke-width: 3px; stroke-linejoin: round; }
.moving-average-series { fill: none; stroke: #fbbf24; stroke-width: 3; stroke-dasharray: 8 5; stroke-linecap: round; stroke-linejoin: round; }
.chart-dot { fill: var(--csv-accent-alt); stroke: var(--csv-panel); stroke-width: 2; }
.chart-average-hit { fill: transparent; stroke: transparent; pointer-events: all; }
.trend-legend { display: flex; flex-wrap: wrap; gap: 14px; margin: 8px 0 0; color: var(--csv-muted); font-size: 10px; }
.trend-legend span { display: inline-flex; align-items: center; gap: 6px; }
.trend-legend i { display: inline-block; width: 18px; border-top: 3px solid var(--csv-accent); }
.trend-legend .average-key { border-top-style: dashed; border-color: #fbbf24; }
.chart-axis-label { fill: var(--csv-muted); font-size: 10px; }
.no-chart-data { margin: 22px 0; color: var(--csv-muted); font-size: 12px; }
.empty-metrics { padding: 28px; text-align: center; }
.empty-metrics h2 { margin: 0 0 8px; font-size: 15px; }
.empty-metrics p { margin: 0; color: var(--csv-muted); font-size: 12px; }
.target-progress-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 14px; margin-top: 16px; }
.target-progress-card { display: grid; gap: 9px; padding: 17px; border: 1px solid var(--csv-border); border-radius: 12px; background: var(--csv-panel); color: var(--csv-text); }
.target-progress-card header { display: flex; justify-content: space-between; align-items: start; gap: 12px; }
.target-progress-card h2 { margin: 2px 0 0; font-size: 16px; }
.target-progress-card header > span { color: var(--csv-muted); font-size: 10px; white-space: nowrap; }
.target-progress-card .eyebrow { margin: 0; color: var(--csv-muted); font: 700 9px ui-monospace, monospace; letter-spacing: .08em; }
.target-period { margin: -5px 0 0; color: var(--csv-muted); font-size: 10px; }
.target-values { display: flex; justify-content: space-between; gap: 10px; color: var(--csv-muted); font-size: 9px; }
.target-values span { display: grid; gap: 4px; }
.target-values strong { color: var(--csv-text); font-size: 13px; font-variant-numeric: tabular-nums; }
.target-scale { position: relative; height: 12px; margin: 3px 6px 0; border-radius: 99px; background: color-mix(in srgb, var(--csv-muted) 18%, transparent); }
.target-scale-line { position: absolute; top: -4px; height: 20px; width: 2px; background: var(--csv-accent-alt); transform: translateX(-50%); }
.target-scale-current { position: absolute; top: 3px; width: 6px; height: 6px; border-radius: 50%; background: var(--csv-accent); box-shadow: 0 0 0 2px var(--csv-panel); transform: translateX(-50%); }
.target-scale-legend { display: flex; justify-content: space-between; margin: -7px 0 0; color: var(--csv-muted); font-size: 9px; }
.target-scale-legend span:first-child { color: var(--csv-accent); }
.target-scale-legend span:last-child { color: var(--csv-accent-alt); }
.target-gap { margin: 0; color: var(--csv-soft); font-size: 11px; }
.target-gap[data-reached="true"] { color: var(--accent-success, #34d399); }
.target-dialog { width: min(760px, calc(100vw - 28px)); max-width: 760px; padding: 0; border: 1px solid var(--csv-border); border-radius: 14px; background: var(--csv-bg); color: var(--csv-text); }
.target-dialog::backdrop { background: rgba(2, 6, 23, .76); backdrop-filter: blur(4px); }

@media (max-width: 980px) {
  .configuration-panel { grid-template-columns: repeat(3, minmax(130px, 1fr)); }
  .measures-field { grid-column: 1 / -1; }
}
@media (max-width: 680px) {
  .csv-scorecards { padding: 14px 12px 32px; }
  .scorecards-header { flex-wrap: wrap; gap: 12px; }
  .heading { order: -1; flex-basis: calc(100% - 130px); }
  .heading h1 { font-size: 20px; }
  .header-actions { margin-left: auto; }
  .save-status { display: none; }
  .setup-panel { grid-template-columns: 1fr; padding: 18px; }
  .contribution-entry { align-items: start; flex-direction: column; }
  .analysis-actions { width: 100%; }
  .upload-actions { align-items: start; flex-direction: column; }
  .configuration-panel { grid-template-columns: 1fr 1fr; gap: 14px; padding: 15px; }
  .measures-field { grid-column: 1 / -1; }
  .period-summary { align-items: start; flex-direction: column; gap: 12px; }
  .period-summary strong { font-size: 11px; }
  .target-values { flex-wrap: wrap; }
}
</style>
