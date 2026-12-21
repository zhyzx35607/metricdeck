<template>
  <div class="metricdeck-root" :data-theme="dashboardShareSnapshot?.theme ?? themeMode"><slot name="compat" />
    <DashboardShareSnapshotView v-if="dashboardShareRoute && dashboardShareSnapshot" :snapshot="dashboardShareSnapshot" />
    <main v-else-if="dashboardShareRoute && dashboardShareLoading" class="snapshot-unavailable" data-testid="dashboard-share-loading">
      <h1>正在加载只读仪表盘</h1>
    </main>
    <main v-else-if="dashboardShareRoute" class="snapshot-unavailable" data-testid="dashboard-share-unavailable">
      <h1>此只读分享链接无效或已撤销</h1>
      <p>请向发布者索取有效的仪表盘分享链接。</p>
      <a :href="appBaseUrl">返回 MetricDeck</a>
    </main>
    <CsvScorecards v-else-if="csvScorecardsOpen" :derived-metrics="derivedViewMetrics" @close="closeCsvScorecards" />
    <DashboardComparison
      v-else-if="dashboardComparisonOpen"
      :dashboards="comparisonDashboards"
      :initial-first-id="String(dataset.id)"
      @close="dashboardComparisonOpen = false"
      @navigate="navigateComparisonDashboard"
    />
    <template v-else>
    <AutoScaleStage
      ref="autoScaleStage"
      :mode="scaleMode"
      :design-width="1920"
      :design-height="1080"
      :enable-shortcut="false"
      @fullscreen-change="handleFullscreenChange"
    >
      <template #default>
        <main ref="cockpitDomRef" class="cockpit-canvas" :class="{ 'has-metric-goals': activeGoalsOnDataset.length > 0, 'has-period-comparison': dashboardPeriodComparisonOpen && !isPresentationActive, 'is-presentation': isPresentationActive, 'is-card-presentation': cardPresentationMode }" data-testid="dashboard-cockpit">
          <!-- Top Executive Masthead -->
          <header class="cockpit-topbar">
            <div class="brand-cluster">
              <div class="brand-badge">MD</div>
              <div>
                <div class="org-tag">{{ dataset.organizationTag }}</div>
                <h1 class="deck-main-title">{{ dataset.title }}</h1>
              </div>
            </div>

          <p v-if="isPresentationActive" class="presentation-scope" data-testid="presentation-scope">
              <span>当前筛选范围</span>{{ presentationScopeText }}
            </p>

            <div v-if="!isPresentationActive" class="topbar-center-pills" role="group" aria-label="切换仪表盘场景" data-snapshot-exclude>
              <button
                v-for="preset in quickScenarios"
                :key="preset.id"
                type="button"
                class="scenario-tab"
                :class="{ 'is-active': activeScenario === preset.id }"
                :aria-pressed="activeScenario === preset.id"
                :data-testid="`scenario-${preset.id}`"
                @click="switchScenario(preset.id)"
              >
                {{ preset.label }}
              </button>
            </div>

            <div v-if="!isPresentationActive" class="topbar-controls" data-snapshot-exclude>
              <div class="status-readout">
                <span class="live-indicator" :class="{ 'is-live': liveStreamEnabled }" />
                <span>{{ liveStreamEnabled ? telemetryStatusLabels[streamStatus] : '静态快照' }} · {{ liveClock }}</span>
              </div>

              <button
                type="button"
                class="ctrl-btn"
                title="切换看板主题"
                data-testid="topbar-theme-toggle"
                @click="toggleTheme"
              >
                {{ themes[themeMode] }}
              </button>

              <button
                type="button"
                class="ctrl-btn"
                title="切换缩放模式（适配 / 铺满 / 滚动）"
                data-testid="topbar-scale-cycle"
                @click="cycleScaleMode"
              >
                缩放：{{ scaleModeLabels[scaleMode] }}
              </button>

              <button
                type="button"
                class="ctrl-btn"
                title="进入全屏演示（快捷键：F）"
                data-testid="presentation-enter"
                @click="enterPresentation"
              >
                ⛶ 全屏演示
              </button>

              <button
                type="button"
                class="ctrl-btn"
                title="全屏逐张浏览当前仪表盘图表"
                data-testid="presentation-cards-enter"
                @click="enterCardPresentation"
              >
                逐卡演示
              </button>

              <button
                type="button"
                class="ctrl-btn"
                data-testid="csv-scorecards-open"
                @click="csvScorecardsOpen = true"
              >
                CSV 指标分析
              </button>

              <div class="view-link-control">
                <button
                  type="button"
                  class="ctrl-btn"
                  data-testid="dashboard-csv-export"
                  :disabled="!dashboardCsvExport"
                  :aria-describedby="dashboardCsvExport ? undefined : 'dashboard-csv-export-empty'"
                  :title="dashboardCsvExport ? '导出当前日期范围内的 KPI 与派生指标观测' : '当前日期范围内没有可导出的有日期观测'"
                  @click="exportDashboardCsv"
                >
                  导出看板 CSV<span v-if="dashboardCsvExport">（{{ dashboardCsvExport.rowCount }} 条）</span>
                </button>
                <label class="dashboard-csv-sort-control">
                  导出顺序
                  <select v-model="dashboardCsvSort" data-testid="dashboard-csv-sort">
                    <option value="date-asc">日期升序</option>
                    <option value="date-desc">日期降序</option>
                  </select>
                </label>
                <span
                  v-if="dashboardCsvExportStatus"
                  class="dashboard-csv-export-status"
                  role="status"
                  aria-live="polite"
                  data-testid="dashboard-csv-export-status"
                >{{ dashboardCsvExportStatus }}</span>
                <span
                  v-if="!dashboardCsvExport"
                  id="dashboard-csv-export-empty"
                  class="dashboard-csv-export-empty"
                  role="status"
                  data-testid="dashboard-csv-export-empty"
                >当前日期范围内没有可导出的有日期观测，请调整日期范围或清除日期筛选。</span>
              </div>

              <button
                type="button"
                class="ctrl-btn"
                data-testid="dashboard-comparison-open"
                @click="dashboardComparisonOpen = true"
              >
                比较仪表盘
              </button>

              <button
                type="button"
                class="ctrl-btn"
                data-testid="dashboard-period-comparison-toggle"
                :aria-expanded="dashboardPeriodComparisonOpen"
                aria-controls="dashboard-period-comparison"
                @click="dashboardPeriodComparisonOpen = !dashboardPeriodComparisonOpen"
              >
                {{ dashboardPeriodComparisonOpen ? '隐藏周期对比' : '看板周期对比' }}
              </button>

              <div class="view-link-control">
                <button
                  type="button"
                  class="ctrl-btn"
                  data-testid="dashboard-analysis-snapshot-export"
                  :disabled="!dashboardPeriodComparisonOpen || !dataset.kpis.length"
                  :aria-describedby="dashboardAnalysisSnapshotHint ? 'dashboard-analysis-snapshot-hint' : undefined"
                  @click="downloadDashboardAnalysisSnapshot"
                >导出分析快照</button>
                <span
                  v-if="dashboardAnalysisSnapshotHint"
                  id="dashboard-analysis-snapshot-hint"
                  class="view-link-status"
                >{{ dashboardAnalysisSnapshotHint }}</span>
              </div>

              <button type="button" class="ctrl-btn" data-testid="dashboard-pdf-export-open" @click="openPdfExport">
                导出 PDF 报告
              </button>

              <button type="button" class="ctrl-btn" data-testid="formula-builder-open" @click="formulaBuilderOpen = true">
                创建公式指标
              </button>

              <button type="button" class="ctrl-btn" data-testid="business-events-open" @click="openBusinessEvents()">
                业务事件{{ focusedBusinessEvent ? '（已定位）' : '' }}
              </button>

              <button type="button" class="ctrl-btn" data-testid="dashboard-notes-jump" @click="openDashboardNotes">
                会议备注
              </button>

              <button type="button" class="ctrl-btn" data-testid="dashboard-local-snapshot-save" :disabled="localSnapshotSaveBusy" @click="saveLocalDashboardSnapshot">
                {{ localSnapshotSaveBusy ? '正在保存…' : '保存快照' }}
              </button>

              <button type="button" class="ctrl-btn" data-testid="dashboard-local-snapshot-open" @click="openLocalDashboardSnapshotComparison">
                快照对比
              </button>

              <button type="button" class="ctrl-btn" data-testid="dashboard-snapshot-open" @click="openDashboardSnapshotPanel">
                分享快照
              </button>

              <div class="view-link-control">
                <button
                  type="button"
                  class="ctrl-btn"
                  data-testid="dashboard-copy-view-link"
                  :disabled="dashboardViewLinkBusy"
                  @click="copyDashboardViewLink()"
                >{{ dashboardViewLinkBusy ? '正在复制…' : '复制当前视图链接' }}</button>
                <span class="view-link-status" role="status" aria-live="polite" data-testid="dashboard-copy-view-status">{{ dashboardViewLinkMessage }}</span>
              </div>

              <button type="button" class="ctrl-btn" aria-label="键盘快捷键" @click="help?.showModal()">?</button>
              <button type="button" class="ctrl-btn" data-testid="edit-mode-toggle" @click="editMode = !editMode">{{ editMode ? '完成编辑' : '编辑布局' }}</button>
              <button
                type="button"
                class="ctrl-btn studio-trigger"
                data-testid="open-studio-btn"
                @click="drawerOpen = true"
              >
                ⚙ 实时工作台
              </button>
            </div>

            <nav v-if="cardPresentationMode" class="presentation-controls" aria-label="逐卡演示控制" data-snapshot-exclude>
              <button type="button" class="ctrl-btn" aria-label="上一张图表" data-testid="presentation-cards-prev" @click="previousPresentationCard">← 上一张</button>
              <span class="presentation-position" aria-live="polite" data-testid="presentation-card-position">{{ presentationCardPosition }}</span>
              <button type="button" class="ctrl-btn" aria-label="下一张图表" data-testid="presentation-cards-next" @click="nextPresentationCard">下一张 →</button>
              <button
                type="button"
                class="ctrl-btn"
                :aria-pressed="presentationCardsAutoPlaying"
                :aria-label="presentationCardsAutoPlaying ? '暂停自动轮播' : '开始自动轮播'"
                data-testid="presentation-cards-autoplay"
                @click="togglePresentationCardsAutoplay"
              >{{ presentationCardsAutoPlaying ? '暂停轮播' : '自动轮播' }}</button>
              <button type="button" class="ctrl-btn presentation-exit" data-testid="presentation-cards-exit" @click="exitCardPresentation">退出演示</button>
            </nav>

            <nav v-else-if="presentationMode" class="presentation-controls" aria-label="演示仪表盘切换" data-snapshot-exclude>
              <button type="button" class="ctrl-btn" aria-label="上一个仪表盘" data-testid="presentation-prev" @click="navigatePresentation(-1)">← 上一个</button>
              <span class="presentation-position" aria-live="polite">{{ presentationPosition }}</span>
              <button type="button" class="ctrl-btn" aria-label="下一个仪表盘" data-testid="presentation-next" @click="navigatePresentation(1)">下一个 →</button>
              <button type="button" class="ctrl-btn presentation-exit" data-testid="presentation-exit" @click="exitPresentation">退出演示</button>
            </nav>
          </header>

          <!-- Row 1: 4 Executive KPI Ticker Cards -->
          <section class="kpi-strip" aria-label="关键绩效指标">
            <KpiTickerCard
              v-for="kpi in topKpiMetrics"
              :key="kpi.id"
              :metric="kpi"
              :goal-active="hasGoal(kpi.id)"
              :goals="goalsFor(kpi.id)"
              :goal-observations="goalObservationsFor(kpi.id)"
              :goal-as-of-date="goalAsOfDateFor(kpi)"
              :trend-goal="kpiTrendGoals[kpi.id]"
              :alert-status="metricAlertViews[kpi.id]?.status ?? 'healthy'"
              :alert-reason="metricAlertViews[kpi.id]?.reason ?? '尚未设置阈值。'"
              @open-details="openMetricDetail"
            />
          </section>

          <MetricAlertCenter
            v-if="!cardPresentationMode"
            :metrics="dataset.kpis"
            :rules="metricRules"
            :alerts="activeAlerts"
            :overall-status="overallAlertStatus"
            :active-count="activeAlertCount"
            :top-reason="topAlertReason"
            :latest-transition="latestAlertTransition"
            @update-rule="updateMetricRule"
            @delete-rule="deleteMetricRule"
            @focus-alert="openAlertTrend"
            @add-annotation="addAnnotation"
            @export-annotations="handleExportAnnotations"
          />

          <div class="derived-metrics-container">
            <div v-if="!cardPresentationMode && hasDatedObservations" class="derived-metrics-toolbar" data-testid="derived-date-filter">
              <span>趋势日期范围</span>
              <label>开始日期<input
                type="date"
                data-testid="derived-date-start"
                :value="activeDerivedDateRange.startDate"
                @input="updateDerivedDateRange('startDate', $event)"
              /></label>
              <label>结束日期<input
                type="date"
                data-testid="derived-date-end"
                :value="activeDerivedDateRange.endDate"
                @input="updateDerivedDateRange('endDate', $event)"
              /></label>
              <button
                type="button"
                data-testid="derived-date-clear"
                :disabled="!activeDerivedDateRange.startDate && !activeDerivedDateRange.endDate"
                @click="clearDerivedDateRange"
              >清除筛选</button>
              <small>按日期范围内的观测快照重新计算卡片和趋势；累计指标展示范围内最新快照。</small>
            </div>
            <section v-if="scenarioDerivedMetrics.length" class="derived-metrics-grid" aria-label="派生指标">
              <article
                v-for="metric in scenarioDerivedMetrics"
                :key="metric.id"
                class="deck-panel derived-metric-card"
                data-present-card
                :data-testid="`derived-scorecard-${metric.id}`"
              >
                <div class="derived-metric-summary">
                  <div class="derived-metric-heading">
                    <div>
                      <p class="derived-metric-eyebrow">派生指标</p>
                      <h2>{{ metric.label }}</h2>
                    </div>
                    <span class="derived-metric-change" :class="derivedMetricDeltaClass(metric)">
                      {{ formatDerivedMetricDelta(metric) }}
                    </span>
                  </div>
                  <p class="derived-metric-value">
                    {{ formatDerivedValue(metric) }} <span>{{ metric.unit }}</span>
                  </p>
                  <p class="derived-metric-formula">{{ formulaLabel(metric.derivedDefinitionId ?? metric.id) }}</p>
                  <p v-if="formulaEvaluation(metric.derivedDefinitionId ?? metric.id)?.numerator && formulaEvaluation(metric.derivedDefinitionId ?? metric.id)?.denominator" class="derived-metric-ratio">
                    {{ formulaEvaluation(metric.derivedDefinitionId ?? metric.id)?.numerator?.label }} {{ formatOperand(formulaEvaluation(metric.derivedDefinitionId ?? metric.id)?.numerator?.value) }}
                    ÷ {{ formulaEvaluation(metric.derivedDefinitionId ?? metric.id)?.denominator?.label }} {{ formatOperand(formulaEvaluation(metric.derivedDefinitionId ?? metric.id)?.denominator?.value) }}
                  </p>
                  <p v-else class="derived-metric-ratio">缺少输入项，无法计算结果。</p>
                </div>
                <div class="derived-metric-chart" :data-testid="`derived-chart-${metric.id}`">
                  <span>{{ metric.label }}趋势</span>
                  <svg viewBox="0 0 320 92" role="img" :aria-label="`${metric.label}趋势图`">
                    <line x1="8" y1="12" x2="312" y2="12" />
                    <line x1="8" y1="46" x2="312" y2="46" />
                    <line x1="8" y1="80" x2="312" y2="80" />
                    <polyline v-for="(line, lineIndex) in derivedChartLines(metric)" :key="`line-${lineIndex}`" :points="line" />
                    <circle
                      v-for="point in derivedChartObservations(metric)"
                      :key="point.date"
                      :cx="point.x"
                      :cy="point.y"
                      :data-date="point.date"
                      :data-value="point.value"
                      r="3"
                    ><title>{{ point.date }} · {{ point.value }}{{ metric.unit }}</title></circle>
                    <text v-if="metric.value !== null" x="310" y="10" text-anchor="end">{{ formatDerivedValue(metric) }} {{ metric.unit }}</text>
                    <text v-else x="160" y="50" text-anchor="middle">暂无当前值</text>
                  </svg>
                </div>
              </article>
            </section>
          </div>

          <DashboardPeriodComparison
            ref="dashboardPeriodComparison"
            v-show="dashboardPeriodComparisonOpen && !isPresentationActive"
            :dashboard-id="String(dataset.id)"
            :dashboard-title="dataset.title"
            :filters="dashboardAnalysisSnapshotFilters"
            :snapshot-visible="dashboardPeriodComparisonOpen && !isPresentationActive"
            :metrics="dataset.kpis"
            :current-range="activeDerivedDateRange"
            @update:current-range="updateDerivedDateRangeValue"
          />

          <KeepAlive>
            <LayoutEditor :key="String(dataset.id)" ref="layoutEditor" :editing="editMode" :scenario="String(dataset.id)">
              <template #default="{ kind }">
                <div v-if="kind === 'trend'" class="trend-chart-drilldown-layout">
                  <component :is="chartComponents[kind]" v-bind="chartProps(kind)" @event-select="openBusinessEvents" @manage-events="openBusinessEvents()" @clear-focus="focusedTrendMetricId = ''" @save-goal="saveTrendGoal" @drilldown="selectTrendDrilldown" />
                  <section v-if="selectedTrendPoint" class="trend-drilldown-panel" data-testid="trend-drilldown-panel" aria-label="趋势点原始观测记录">
                    <header>
                      <div>
                        <h3>趋势点明细</h3>
                        <p>{{ selectedTrendDrilldownDate || selectedTrendPoint.point.timestamp }}</p>
                      </div>
                      <button type="button" data-testid="trend-drilldown-close" aria-label="关闭趋势点明细" @click="selectedTrendPoint = null">关闭</button>
                    </header>
                    <div v-if="selectedTrendDrilldownRecords.length" class="trend-drilldown-records">
                      <article v-for="record in selectedTrendDrilldownRecords" :key="record.metricId" data-testid="trend-drilldown-record">
                        <span>{{ record.date }}</span>
                        <strong>{{ record.label }}</strong>
                        <span>{{ record.valueDisplay }}</span>
                        <span>{{ record.unit }}</span>
                      </article>
                    </div>
                    <p v-else data-testid="trend-drilldown-empty">当前筛选下未找到对应的原始观测记录</p>
                  </section>
                </div>
                <component v-else :is="chartComponents[kind]" v-bind="chartProps(kind)" @event-select="openBusinessEvents" @manage-events="openBusinessEvents()" @clear-focus="focusedTrendMetricId = ''" @save-goal="saveTrendGoal" />
              </template>
            </LayoutEditor>
          </KeepAlive>

          <section
            v-show="!presentationMode && !cardPresentationMode"
            ref="dashboardNotesSection"
            class="dashboard-notes-section"
            data-snapshot-exclude
            aria-label="仪表盘会议备注"
          >
            <DashboardNotes
              :dashboard-id="String(dataset.id)"
              :dashboard-title="dataset.title"
              :create-after-presentation="presentationEndedSignal"
            />
          </section>
        </main>
      </template>
    </AutoScaleStage>

    <dialog ref="help" aria-labelledby="shortcuts-title">
      <h2 id="shortcuts-title">键盘快捷键</h2>
      <p><kbd>?</kbd> 打开此帮助 · <kbd>Esc</kbd> 关闭对话框</p>
      <p><kbd>F</kbd> 切换全屏 · <kbd>E</kbd> 切换布局编辑</p>
      <p><kbd>Ctrl/⌘ Z</kbd> 撤销 · <kbd>Ctrl/⌘ Shift Z</kbd> 在编辑模式下重做</p>
      <form method="dialog"><button>关闭</button></form>
    </dialog>
    <dialog ref="metricDetailDialog" class="metric-detail-dialog" aria-labelledby="metric-detail-title" data-testid="metric-detail-dialog">
      <template v-if="selectedMetric">
        <header class="metric-detail-header">
          <div>
            <p class="detail-eyebrow">指标目标</p>
            <h2 id="metric-detail-title">{{ selectedMetric.label }}</h2>
          </div>
          <button type="button" aria-label="关闭指标详情" data-testid="metric-detail-close" @click="closeMetricDetail">×</button>
        </header>
        <section class="metric-detail-summary" aria-label="指标当前范围摘要" data-testid="metric-detail-summary">
          <div>
            <span>当前范围值</span>
            <strong data-testid="metric-detail-current-value">{{ formatMetricPeriodValue(metricPeriodComparison?.currentValue ?? null, selectedMetric) }}</strong>
            <small data-testid="metric-detail-current-range">
              {{ activeDerivedDateRange.startDate || '未设置' }} 至 {{ activeDerivedDateRange.endDate || '未设置' }}
            </small>
          </div>
          <p v-if="selectedMetric.detailContext" data-testid="metric-detail-context">{{ selectedMetric.detailContext }}</p>
        </section>
        <section class="metric-observations" aria-label="指标观测历史">
          <header class="metric-observations-header">
            <h3>历史观测</h3>
            <button
              type="button"
              :disabled="!selectedMetricCsvExport.csv"
              :aria-describedby="selectedMetricCsvExport.emptyMessage ? 'metric-detail-export-empty' : undefined"
              data-testid="metric-detail-export-csv"
              @click="exportSelectedMetricCsv"
            >导出时间序列 CSV</button>
          </header>
          <p>目标设置与只读观测记录分别保存。</p>
          <p
            v-if="selectedMetricCsvExport.emptyMessage"
            id="metric-detail-export-empty"
            role="status"
            data-testid="metric-detail-export-empty"
          >{{ selectedMetricCsvExport.emptyMessage }}</p>
          <table>
            <thead><tr><th scope="col">日期</th><th scope="col">观测值</th></tr></thead>
            <tbody>
              <tr v-for="observation in selectedMetricObservations" :key="observation.date">
                <td>{{ observation.date }}</td><td>{{ formatMetricPeriodValue(observation.value, selectedMetric) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <section class="metric-period-comparison" aria-labelledby="metric-period-comparison-title" data-testid="metric-comparison-panel">
          <header>
            <div>
              <h3 id="metric-period-comparison-title">本期与上期对比</h3>
              <p>本期范围与仪表盘趋势同步，上期可独立选择；沿用指标原有聚合口径。</p>
            </div>
          </header>
          <div class="metric-period-date-ranges">
            <div class="metric-period-date-group">
              <h4>本期</h4>
              <label>开始日期
                <input
                  type="date"
                  :value="activeDerivedDateRange.startDate"
                  data-testid="comparison-current-start"
                  @input="updateDerivedDateRange('startDate', $event)"
                >
              </label>
              <label>结束日期
                <input
                  type="date"
                  :value="activeDerivedDateRange.endDate"
                  data-testid="comparison-current-end"
                  @input="updateDerivedDateRange('endDate', $event)"
                >
              </label>
              <p data-testid="comparison-current-period">
                {{ metricPeriodComparison?.currentRange.startDate || '未设置' }} 至 {{ metricPeriodComparison?.currentRange.endDate || '未设置' }}
              </p>
            </div>
            <div class="metric-period-date-group">
              <h4>上期</h4>
              <label>开始日期
                <input
                  type="date"
                  :value="metricPeriodComparison?.previousRange?.startDate ?? ''"
                  data-testid="comparison-previous-start"
                  @input="updateMetricComparisonPreviousDateRange('startDate', $event)"
                >
              </label>
              <label>结束日期
                <input
                  type="date"
                  :value="metricPeriodComparison?.previousRange?.endDate ?? ''"
                  data-testid="comparison-previous-end"
                  @input="updateMetricComparisonPreviousDateRange('endDate', $event)"
                >
              </label>
              <p data-testid="comparison-previous-period">
                {{ metricPeriodComparison?.previousRange?.startDate || '未设置' }} 至 {{ metricPeriodComparison?.previousRange?.endDate || '未设置' }}
              </p>
              <button type="button" data-testid="comparison-previous-reset" @click="resetMetricComparisonPreviousDateRange">恢复相邻周期</button>
            </div>
          </div>
          <div class="metric-period-results">
            <article>
              <h4>本期数值</h4>
              <p data-testid="comparison-current-value">{{ formatMetricPeriodValue(metricPeriodComparison?.currentValue ?? null, selectedMetric) }}</p>
              <small data-testid="comparison-current-period-result">{{ metricPeriodComparison?.currentRange.startDate || '未设置' }} 至 {{ metricPeriodComparison?.currentRange.endDate || '未设置' }}</small>
            </article>
            <article>
              <h4>上期数值</h4>
              <p data-testid="comparison-previous-value">{{ formatMetricPeriodValue(metricPeriodComparison?.previousValue ?? null, selectedMetric) }}</p>
              <small data-testid="comparison-previous-period-result">{{ metricPeriodComparison?.previousRange?.startDate || '未设置' }} 至 {{ metricPeriodComparison?.previousRange?.endDate || '未设置' }}</small>
            </article>
            <article>
              <h4>差额</h4>
              <p data-testid="comparison-difference">{{ formatMetricPeriodDifference(metricPeriodComparison?.difference ?? null, selectedMetric) }}</p>
            </article>
            <article>
              <h4>变化比例</h4>
              <p data-testid="comparison-change">{{ formatMetricPeriodPercent(metricPeriodComparison?.percentChange ?? null) }}</p>
            </article>
          </div>
          <div class="metric-period-coverage" role="group" aria-label="周期数据覆盖" data-testid="comparison-coverage">
            <article>
              <h4>本期覆盖</h4>
              <p data-testid="comparison-current-coverage-days">
                {{ metricPeriodComparison?.currentCoverage ? `已记录 ${metricPeriodComparison.currentCoverage.recordedDays} / ${metricPeriodComparison.currentCoverage.calendarDays} 天` : '暂无覆盖数据' }}
              </p>
              <small data-testid="comparison-current-coverage-values">
                {{ metricPeriodComparison?.currentCoverage ? `有效值 ${metricPeriodComparison.currentCoverage.validValues} 条 · 缺失值 ${metricPeriodComparison.currentCoverage.missingValues} 条` : '暂无覆盖数据' }}
              </small>
            </article>
            <article>
              <h4>上期覆盖</h4>
              <p data-testid="comparison-previous-coverage-days">
                {{ metricPeriodComparison?.previousCoverage ? `已记录 ${metricPeriodComparison.previousCoverage.recordedDays} / ${metricPeriodComparison.previousCoverage.calendarDays} 天` : '暂无覆盖数据' }}
              </p>
              <small data-testid="comparison-previous-coverage-values">
                {{ metricPeriodComparison?.previousCoverage ? `有效值 ${metricPeriodComparison.previousCoverage.validValues} 条 · 缺失值 ${metricPeriodComparison.previousCoverage.missingValues} 条` : '暂无覆盖数据' }}
              </small>
            </article>
            <p class="metric-period-coverage-note" data-testid="comparison-coverage-note">
              已记录天数按日期去重；未记录日期不计为缺失值。
            </p>
          </div>
          <p v-if="!selectedMetricHasDatedObservations" class="metric-period-status" role="status" data-testid="comparison-status">
            该指标暂无带日期的历史观测，无法进行周期对比。
          </p>
          <p v-else-if="metricPeriodComparison?.unavailableReason" class="metric-period-status" role="status" data-testid="comparison-status">
            {{ metricPeriodComparison.unavailableReason }}
          </p>
          <p v-if="metricPeriodComparison?.currentBaselineAssumedZero || metricPeriodComparison?.previousBaselineAssumedZero" class="metric-period-note">
            区间前暂无有效快照，累计指标基线按 0 计算。
          </p>
          <div class="metric-period-share-control">
            <button
              type="button"
              data-testid="comparison-copy-link"
              :disabled="dashboardViewLinkBusy"
              @click="copyDashboardViewLink(true)"
            >{{ dashboardViewLinkBusy ? '正在复制…' : '复制周期对比链接' }}</button>
            <span role="status" aria-live="polite" data-testid="comparison-copy-link-status">{{ dashboardViewLinkMessage }}</span>
          </div>
        </section>
        <MetricGoalPanel
          :key="selectedMetric.id"
          :metric-id="selectedMetric.id"
          :metric-label="selectedMetric.label"
          :unit="selectedMetric.unit"
          :current-value="selectedMetric.value"
          :aggregation="selectedMetric.aggregation"
          :cumulative="selectedMetric.cumulative ?? false"
          :observations="selectedMetricFullHistory?.observations ?? []"
          :as-of-date="selectedMetricAsOfDate"
          :clearable="true"
          :goals="goalsFor(selectedMetric.id)"
          @save="handleSaveGoal"
          @remove="handleRemoveGoal"
          @close="closeMetricDetail"
        />
        <BusinessEventEditor
          v-model="businessEvents"
          :metrics="dashboardKpiEventMetrics"
          :metric-id="selectedMetric.id"
          :default-date="selectedMetricAsOfDate"
        />
      </template>
    </dialog>
    <dialog ref="businessEventDialog" class="business-event-dialog" aria-labelledby="business-event-dialog-title" data-testid="business-event-dialog">
      <header class="metric-detail-header">
        <h2 id="business-event-dialog-title">趋势业务事件</h2>
        <button type="button" aria-label="关闭业务事件" @click="businessEventDialog?.close()">×</button>
      </header>
      <p v-if="!calendarTrendPoints.length" class="business-event-hint">当前趋势使用时刻标签。导入含 YYYY-MM-DD 日期的趋势数据后，图中会显示日历事件。</p>
      <div v-if="focusedBusinessEvent" class="business-event-location">
        <span>已定位 {{ focusedBusinessEvent.title }} · {{ focusedBusinessEvent.startDate }} 至 {{ focusedBusinessEvent.endDate }}</span>
        <button type="button" @click="focusedBusinessEventId = ''">显示全部日期</button>
      </div>
      <p v-if="businessEventMessage" class="business-event-hint" role="status">{{ businessEventMessage }}</p>
      <BusinessEventDetails :event="selectedBusinessEvent" @close="selectedBusinessEventId = ''" />
      <BusinessEventEditor v-model="businessEvents" :metrics="businessEventMetrics" :default-date="calendarTrendPoints.at(-1)?.date" @locate="locateBusinessEvent" />
    </dialog>
    <dialog ref="dashboardSnapshotDialog" class="dashboard-snapshot-dialog" aria-labelledby="snapshot-panel-title" data-testid="dashboard-snapshot-dialog">
      <SnapshotPanel
        :draft="dashboardShareDraft"
        :snapshots="dashboardShareSnapshots"
        :busy-action="dashboardShareBusyAction"
        :status-message="dashboardShareMessage"
        @publish="publishDashboardShareSnapshot"
        @update="updateDashboardShareSnapshot"
        @duplicate="duplicateDashboardShareSnapshot"
        @revoke="revokeDashboardShareSnapshot"
        @close="dashboardSnapshotDialog?.close()"
      />
    </dialog>
    <dialog ref="localSnapshotDialog" class="local-snapshot-dialog" aria-labelledby="local-snapshot-title" data-testid="local-snapshot-dialog">
      <section class="local-snapshot-panel" :aria-busy="localSnapshotSaveBusy">
        <header class="metric-detail-header">
          <div>
            <p class="detail-eyebrow">MetricDeck · 本地存档</p>
            <h2 id="local-snapshot-title">最近两次快照对比</h2>
          </div>
          <button type="button" aria-label="关闭本地快照对比" @click="localSnapshotDialog?.close()">×</button>
        </header>

        <p v-if="localSnapshotMessage" class="local-snapshot-message" role="status" data-testid="local-snapshot-status">{{ localSnapshotMessage }}</p>

        <template v-if="currentLocalDashboardSnapshot && previousLocalDashboardSnapshot">
          <div class="local-snapshot-details" data-testid="local-snapshot-details">
            <div>
              <span>当前存档</span>
              <strong>{{ formatLocalSnapshotTime(currentLocalDashboardSnapshot.savedAt) }}</strong>
              <small>{{ formatLocalSnapshotRange(currentLocalDashboardSnapshot) }}</small>
            </div>
            <div>
              <span>上次存档</span>
              <strong>{{ formatLocalSnapshotTime(previousLocalDashboardSnapshot.savedAt) }}</strong>
              <small>{{ formatLocalSnapshotRange(previousLocalDashboardSnapshot) }}</small>
            </div>
          </div>
          <div class="local-snapshot-table-wrap">
            <table class="local-snapshot-table" aria-label="最近两次存档的指标比较">
              <thead>
                <tr><th scope="col">指标</th><th scope="col">当前</th><th scope="col">上次</th><th scope="col">变化</th><th scope="col">状态</th></tr>
              </thead>
              <tbody>
                <tr v-for="metric in localSnapshotComparison" :key="metric.id">
                  <th scope="row">{{ metric.label }}</th>
                  <td>{{ formatLocalSnapshotValue(metric.current, metric.unit) }}</td>
                  <td>{{ formatLocalSnapshotValue(metric.previous, metric.unit) }}</td>
                  <td>{{ formatLocalSnapshotDelta(metric.delta, metric.unit) }}</td>
                  <td><span class="local-snapshot-status-pill" :class="`is-${metric.status}`">{{ localSnapshotStatusLabel(metric.status) }}</span></td>
                </tr>
                <tr v-if="!localSnapshotComparison.length"><td colspan="5" class="local-snapshot-no-metrics">两次存档没有可比较的指标。</td></tr>
              </tbody>
            </table>
          </div>
        </template>
        <p v-else class="local-snapshot-empty" data-testid="local-snapshot-empty">
          <template v-if="localDashboardSnapshots.length">这是该仪表盘的首次本地存档，目前没有历史记录可供比较。再次保存快照后即可查看指标变化。</template>
          <template v-else>暂无本地历史记录。保存一次快照后，再次保存即可查看指标变化。</template>
        </p>

        <footer class="local-snapshot-actions">
          <button type="button" class="ctrl-btn" :disabled="localSnapshotSaveBusy" data-testid="local-snapshot-save-again" @click="saveLocalDashboardSnapshot">
            {{ localSnapshotSaveBusy ? '正在保存…' : '保存当前快照' }}
          </button>
          <button type="button" class="ctrl-btn" @click="localSnapshotDialog?.close()">关闭</button>
        </footer>
      </section>
    </dialog>
    <LiveStudioDrawer
      :open="drawerOpen"
      :dataset="dataset"
      :active-scenario="activeScenario"
      v-model:theme="themeMode"
      v-model:palette="palette"
      v-model:source="streamSource"
      :stream-status="streamStatus"
      :export-message="exportMessage"
      v-model:scale-mode="scaleMode"
      v-model:live-stream="liveStreamEnabled"
      @close="drawerOpen = false"
      @select-scenario="switchScenario"
      @apply-dataset="handleApplyCustomDataset"
      @export-svg="handleExportSvg"
      @export-html="handleExportHtml"
      @export-png="handleExportPng"
    />
    <DashboardPdfExport
      :open="pdfExportOpen"
      :title="pdfReport.title"
      :date-range="pdfReport.dateRange"
      :metric-names="pdfReport.metricNames"
      :charts="pdfReport.charts"
      :scenario="pdfReport.scenario"
      @close="pdfExportOpen = false"
    />
    <FormulaBuilder
      :open="formulaBuilderOpen"
      :metrics="dataset.kpis"
      @close="formulaBuilderOpen = false"
      @save="saveDerivedMetric"
    />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeMount, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import AlertFeedTicker from './components/charts/AlertFeedTicker.vue'
import SankeyFlowChart from './components/charts/SankeyFlowChart.vue'
import RadarBenchmarkChart from './components/charts/RadarBenchmarkChart.vue'
import FlameTimelineChart from './components/charts/FlameTimelineChart.vue'
import TopologyGraphChart from './components/charts/TopologyGraphChart.vue'
import BoxDistributionChart from './components/charts/BoxDistributionChart.vue'
import GaugeClusterCard from './components/charts/GaugeClusterCard.vue'
import LayoutEditor from './components/studio/LayoutEditor.vue'
import { startTelemetry, streamUrl } from './services/telemetryStream'
import { chartNames, defaultLayout, type ChartKind } from './utils/layout'
import type { ConnectionStatus, TelemetrySource } from './services/telemetryStream'
import DonutRoseChart from './components/charts/DonutRoseChart.vue'
import KpiTickerCard from './components/charts/KpiTickerCard.vue'
import SparkTrendChart from './components/charts/SparkTrendChart.vue'
import SpatialGridMap from './components/charts/SpatialGridMap.vue'
import AutoScaleStage from './components/stage/AutoScaleStage.vue'
import { useDashboardPresentMode } from './features/dashboard-present-mode/useDashboardPresentMode'
import DashboardNotes from './features/dashboard-notes/DashboardNotes.vue'
import LiveStudioDrawer from './components/studio/LiveStudioDrawer.vue'
import MetricAlertCenter from './features/metric-alerts/MetricAlertCenter.vue'
import CsvScorecards from './features/csv-scorecards/CsvScorecards.vue'
import DashboardComparison from './features/dashboard-comparison/DashboardComparison.vue'
import DashboardPeriodComparison from './features/period-comparison/DashboardPeriodComparison.vue'
import MetricGoalPanel from './features/metric-goals/ui/MetricGoalPanel.vue'
import MetricGoalCard from './features/metric-goals/ui/MetricGoalCard.vue'
import { buildMetricTimeSeriesCsv, getMetricTimeSeriesObservations } from './features/metric-detail/export'
import { compareMetricPeriods, type MetricPeriodComparison, type MetricPeriodRange } from './features/period-comparison/metric-comparison'
import FormulaBuilder from './features/formula-builder/FormulaBuilder.vue'
import DashboardPdfExport, { type DashboardPdfChart } from './features/dashboard-pdf-export/DashboardPdfExport.vue'
import SnapshotPanel from './features/dashboard-share-snapshot/SnapshotPanel.vue'
import DashboardShareSnapshotView from './features/dashboard-share-snapshot/DashboardShareSnapshotView.vue'
import {
  compareDashboardSnapshots,
  createDashboardSnapshot,
  readDashboardSnapshots,
  saveDashboardSnapshot,
  type DashboardSnapshot,
  type DashboardSnapshotMetricComparison,
  type DashboardSnapshotComparisonStatus
} from './features/dashboard-snapshot/snapshot'
import {
  dashboardShareIdFromUrl,
  createDashboardShareSnapshot,
  loadManagedDashboardShares,
  publishDashboardShare,
  readDashboardShare,
  revokeDashboardShare,
  updateDashboardShare,
  type DashboardShareSnapshot,
  type DashboardShareSnapshotDraft
} from './features/dashboard-sharing/share'
import BusinessEventEditor from './features/business-event-annotations/BusinessEventEditor.vue'
import BusinessEventDetails from './features/business-event-annotations/BusinessEventDetails.vue'
import { isBusinessEventDate, normalizeBusinessEventState, type BusinessEvent, type BusinessEventState } from './features/business-event-annotations/events'
import { businessEventTrendCoversRange, businessEventTrendWindow } from './features/chart-annotations/locate'
import { evaluateFormula, type FormulaEvaluation } from './features/formula-builder/formula'
import { toFormulaMetrics, withDerivedMetrics, withoutDerivedMetrics, type DerivedMetricDefinition, type DerivedMetricFormat } from './features/derived-metrics/metrics'
import type { SnapshotMetric } from './features/csv-scorecards/snapshot'
import { loadMetricGoals, removeMetricGoal, saveMetricGoal, type GoalPeriod, type MetricGoal } from './features/metric-goals/data/goal'
import { validateDashboardJson } from './utils/validator'
import { themes, paletteTokens, type Palette } from './utils/themes'
import { cloneScenarioDataset, SCENARIO_PRESETS } from './data/presets'
import type { DashboardDataset, KpiMetric, ScaleMode, ScenarioId, ThemeMode, TrendPoint, TrendSeriesConfig } from './types/dashboard'
import { exportAnnotationsCsv, type MetricAnnotation } from './features/metric-alerts/annotations'
import { evaluateMetricThreshold, type MetricAlertStatus, type MetricThresholdRule } from './features/metric-alerts/thresholds'
import {
  getMetricTrendGoal,
  isTrendGoalConfig,
  loadTrendGoalConfigs,
  saveTrendGoalConfigs,
  type TrendGoalConfig
} from './features/chart-goal-lines/goalLines'
import {
  captureStageSvg,
  exportStagePng,
  buildHtmlSnapshotDocument,
  triggerFileDownload
} from './utils/snapshot'

const appBaseUrl = import.meta.env.BASE_URL
const derivedMetricStorageKey = 'metricdeck.derived-metrics.v1'
const derivedDateRangeStorageKey = 'metricdeck.derived-date-ranges.v1'
const metricComparisonPreviousRangesStorageKey = 'metricdeck.metric-comparison-previous-ranges.v1'
const businessEventStorageKey = 'metricdeck.business-events.v1'
const businessEventDashboardStorageKey = 'metricdeck.business-event-dashboard.v1'
interface DerivedDateRange {
  startDate: string
  endDate: string
}

interface DerivedChartPoint {
  date: string
  value: number
  x: number
  y: number
}

const emptyDerivedDateRange: DerivedDateRange = { startDate: '', endDate: '' }

function isValidDateInput(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function loadDerivedDateRanges(): Record<string, DerivedDateRange> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(derivedDateRangeStorageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
    return Object.fromEntries(Object.entries(saved).flatMap(([scenarioId, range]) => {
      if (!range || typeof range !== 'object' || Array.isArray(range)) return []
      const candidate = range as Partial<DerivedDateRange>
      return [[scenarioId, {
        startDate: isValidDateInput(candidate.startDate) ? candidate.startDate : '',
        endDate: isValidDateInput(candidate.endDate) ? candidate.endDate : ''
      }]]
    }))
  } catch {
    return {}
  }
}

function loadMetricComparisonPreviousRanges(): Record<string, MetricPeriodRange> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(metricComparisonPreviousRangesStorageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
    return Object.fromEntries(Object.entries(saved).flatMap(([key, range]) => {
      if (!range || typeof range !== 'object' || Array.isArray(range)) return []
      const candidate = range as Partial<MetricPeriodRange>
      return [[key, {
        startDate: isValidDateInput(candidate.startDate) ? candidate.startDate : '',
        endDate: isValidDateInput(candidate.endDate) ? candidate.endDate : ''
      }]]
    }))
  } catch {
    return {}
  }
}

type PresentationSnapshot = {
  dataset: DashboardDataset
  activeScenario: ScenarioId
  editMode: boolean
  scaleMode: ScaleMode
  focusedBusinessEventId: string
  focusedTrendMetricId: string
  selectedBusinessEventId: string
  selectedMetricId: string
}

type FullscreenToggle = () => void | Promise<void>

let dashboardSnapshotSaveTimer: ReturnType<typeof setTimeout> | undefined
let dashboardSnapshotMaxWaitTimer: ReturnType<typeof setTimeout> | undefined
let comparisonNavigationInProgress = false
let presentationDataIsolation = false
let presentationExitInProgress = false
let cardPresentationEditModeSnapshot: boolean | undefined
let presentationFullscreenToggle: FullscreenToggle | undefined
let presentationFullscreenRequest: Promise<void> | undefined
const derivedMetricDefinitions = ref<DerivedMetricDefinition[]>(loadDerivedMetricDefinitions())
const derivedDateRanges = ref<Record<string, DerivedDateRange>>(loadDerivedDateRanges())
const savedBusinessEventStates = loadBusinessEventStates()
const savedTrendGoals = loadTrendGoalConfigs()
const dataset = ref<DashboardDataset>(withDerivedMetrics(restoreTrendGoal(restoreBusinessEvents(loadBusinessEventDashboard())), derivedMetricDefinitions.value))
const activeScenario = ref<ScenarioId>(scenarioIdFor(dataset.value))
const activeDerivedDateRange = computed(() => derivedDateRanges.value[String(dataset.value.id)] ?? emptyDerivedDateRange)
const dashboardPeriodComparisonOpen = ref(false)
const dashboardPeriodComparison = ref<InstanceType<typeof DashboardPeriodComparison>>()
const dashboardAnalysisSnapshotHint = computed(() => !dashboardPeriodComparisonOpen.value
  ? '请先展开“看板周期对比”，再导出当前展示的结果。'
  : !dataset.value.kpis.length ? '当前看板没有可比较的指标。' : '')
const dashboardViewLinkMessage = ref('')
const dashboardViewLinkBusy = ref(false)
const hasDerivedDateRange = computed(() => Boolean(activeDerivedDateRange.value.startDate || activeDerivedDateRange.value.endDate))
const hasDatedObservations = computed(() => withoutDerivedMetrics(dataset.value).kpis.some(metric =>
  metric.observations?.some(({ date }) => isValidDateInput(date))
))
const filteredSourceDataset = computed(() => {
  const source = withoutDerivedMetrics(dataset.value)
  if (!hasDerivedDateRange.value) return source
  const { startDate, endDate } = activeDerivedDateRange.value
  return {
    ...source,
    kpis: source.kpis.map(metric => {
      if (!metric.observations) return metric
      const observations = metric.observations
        .filter(({ date }) => isValidDateInput(date) && (!startDate || date >= startDate) && (!endDate || date <= endDate))
        .slice()
        .sort((left, right) => left.date.localeCompare(right.date))
      const latestObservation = observations[observations.length - 1]
      return {
        ...metric,
        value: latestObservation?.value ?? null,
        sparkline: observations.map(({ value }) => value ?? Number.NaN),
        observations
      }
    })
  }
})
const derivedDatasetForRange = computed(() => withDerivedMetrics(filteredSourceDataset.value, derivedMetricDefinitions.value))
const dashboardShareRoute = ref(typeof window !== 'undefined' && window.location.hash.startsWith('#dashboard-share='))
const dashboardShareSnapshot = ref<DashboardShareSnapshot | null>(null)
const dashboardShareLoading = ref(dashboardShareRoute.value)
const dashboardShareSnapshots = ref<DashboardShareSnapshot[]>(loadManagedDashboardShares().map(share => share.snapshot))
const dashboardShareDraft = ref<DashboardShareSnapshotDraft>({
  dateRange: '', dataset: dataset.value, theme: 'cyber-dark', layout: [], filters: {}
})
const dashboardShareMessage = ref('')
const dashboardShareBusyAction = ref<'publish' | 'update' | 'duplicate' | 'revoke' | null>(null)
let dashboardShareLoadRequest = 0
const csvScorecardsOpen = ref(typeof window !== 'undefined' && window.location.hash.startsWith('#dashboard-view='))
const dashboardComparisonOpen = ref(false)
const themeMode = ref<ThemeMode>('cyber-dark')
const scaleMode = ref<ScaleMode>('fit')
const liveStreamEnabled = ref<boolean>(false)
const drawerOpen = ref<boolean>(false)
const formulaBuilderOpen = ref(false)
const pdfExportOpen = ref(false)
const presentationMode = ref(false)
const cardPresentationMode = ref(false)
const isPresentationActive = computed(() => presentationMode.value || cardPresentationMode.value)
const presentationEndedSignal = ref(0)
const presentationFullscreenActive = ref(false)
const presentationSnapshot = ref<PresentationSnapshot | null>(null)
const presentationIndex = ref(0)
const pdfReport = ref<{ title: string; dateRange: string; metricNames: string[]; charts: DashboardPdfChart[]; scenario?: string }>({
  title: '', dateRange: '', metricNames: [], charts: []
})
const editMode = ref(false)
const help = ref<HTMLDialogElement>()
const metricDetailDialog = ref<HTMLDialogElement>()
const businessEventDialog = ref<HTMLDialogElement>()
const dashboardSnapshotDialog = ref<HTMLDialogElement>()
const localSnapshotDialog = ref<HTMLDialogElement>()
const localDashboardSnapshots = ref<DashboardSnapshot[]>([])
const localSnapshotSaveBusy = ref(false)
const localSnapshotMessage = ref('')
watch(() => String(dataset.value.id), async dashboardId => {
  localDashboardSnapshots.value = readDashboardSnapshots(dashboardId)
  localSnapshotMessage.value = ''
  if (localDashboardSnapshots.value.length < 2) return
  await nextTick()
  if (localSnapshotDialog.value && !localSnapshotDialog.value.open) localSnapshotDialog.value.showModal()
}, { immediate: true })
const layoutEditor = ref<InstanceType<typeof LayoutEditor>>()
const autoScaleStage = ref<InstanceType<typeof AutoScaleStage>>()
const selectedBusinessEventId = ref('')
const focusedBusinessEventId = ref('')
const focusedTrendMetricId = ref('')
const selectedTrendPoint = shallowRef<{
  point: Readonly<TrendPoint>
  series: Array<{ label: string; unit: string }>
} | null>(null)
const businessEventMessage = ref('')
const selectedMetricId = ref('')
const palette = ref<Palette>({})
const streamSource = ref<TelemetrySource>({ protocol: 'poll', url: '' })
const exportMessage = ref('')
const streamStatus = ref<ConnectionStatus>('stopped')
const chartComponents = {rose:DonutRoseChart,alerts:AlertFeedTicker,spatial:SpatialGridMap,trend:SparkTrendChart,sankey:SankeyFlowChart,radar:RadarBenchmarkChart,flame:FlameTimelineChart,topology:TopologyGraphChart,box:BoxDistributionChart,gauge:GaugeClusterCard,goal:MetricGoalCard}
const cockpitDomRef = ref<HTMLElement | null>(null)
const dashboardNotesSection = ref<HTMLElement | null>(null)
const {
  position: presentationCardPosition,
  isAutoPlaying: presentationCardsAutoPlaying,
  previous: previousPresentationCard,
  next: nextPresentationCard,
  toggleAutoplay: togglePresentationCardsAutoplay
} = useDashboardPresentMode(cockpitDomRef, cardPresentationMode)
const metricGoals = ref<MetricGoal[]>(loadMetricGoals())
const businessEvents = computed<BusinessEventState>({
  get: () => normalizeBusinessEventState(dataset.value.businessEvents),
  set: value => { dataset.value = { ...dataset.value, businessEvents: normalizeBusinessEventState(value) } }
})
const selectedBusinessEvent = computed(() => businessEvents.value.events.find(event => event.id === selectedBusinessEventId.value) ?? null)
const focusedBusinessEvent = computed(() => businessEvents.value.events.find(event => event.id === focusedBusinessEventId.value) ?? null)
const dashboardAnalysisSnapshotFilters = computed(() => {
  const { startDate, endDate } = activeDerivedDateRange.value
  const focusedMetric = dataset.value.kpis.find(metric => metric.id === focusedTrendMetricId.value)
  const event = focusedBusinessEvent.value
  return [
    {
      label: '趋势日期范围',
      value: startDate || endDate ? `${startDate || '不限'} 至 ${endDate || '不限'}` : '全部日期（未设置日期筛选）'
    },
    {
      label: '趋势聚焦指标（仅影响趋势，不限制周期对比指标）',
      value: focusedMetric?.label ?? '默认趋势指标'
    },
    {
      label: '趋势业务事件（仅影响趋势，不限制周期对比指标）',
      value: event ? `${event.title} · ${event.startDate} 至 ${event.endDate}` : '未定位业务事件'
    }
  ]
})
const businessEventMetrics = computed(() => [
  { label: dataset.value.trend.primaryLabel, unit: dataset.value.trend.primaryUnit, fallbackId: 'trend-primary' },
  { label: dataset.value.trend.secondaryLabel, unit: dataset.value.trend.secondaryUnit, fallbackId: 'trend-secondary' }
].map(series => ({ id: dataset.value.kpis.find(metric => metric.label === series.label && metric.unit === series.unit)?.id ?? series.fallbackId, label: series.label })))
const dashboardKpiEventMetrics = computed(() => {
  const metrics = [
    ...dataset.value.kpis.map(({ id, label }) => ({ id, label })),
    ...businessEventMetrics.value
  ]
  return metrics.filter((metric, index) => metrics.findIndex(candidate => candidate.id === metric.id) === index)
})
const kpiTrendGoals = computed(() => Object.fromEntries(dataset.value.kpis.map(metric => [
  metric.id, getMetricTrendGoal(dataset.value.trend, metric)
])))
const calendarTrendPoints = computed(() => dataset.value.trend.points.flatMap((point, index) => {
  const date = point.timestamp.slice(0, 10)
  return isBusinessEventDate(date) ? [{ index, date }] : []
}))
const businessEventTrend = computed(() => {
  const trend = dataset.value.trend
  const event = focusedBusinessEvent.value
  const points = event ? businessEventTrendWindow(trend.points, event.startDate, event.endDate) : trend.points
  const { startDate, endDate } = activeDerivedDateRange.value
  return {
    ...trend,
    points: hasDerivedDateRange.value ? points.filter(point => {
      const date = point.timestamp.slice(0, 10)
      return !isBusinessEventDate(date) || ((!startDate || date >= startDate) && (!endDate || date <= endDate))
    }) : points
  }
})
const focusedIndependentMetric = computed(() => derivedDatasetForRange.value.kpis.find(metric =>
  metric.id === focusedTrendMetricId.value && !businessEventMetrics.value.some(series => series.id === metric.id)
))
const displayedTrend = computed<TrendSeriesConfig>(() => {
  const metric = focusedIndependentMetric.value
  if (!metric) return businessEventTrend.value
  const observations = metric.observations ?? []
  const values = metric.sparkline.length ? metric.sparkline : metric.value === null ? [] : [metric.value]
  return {
    title: `${metric.label}趋势`,
    subtitle: observations.length ? `${observations.length} 个日期的观测记录` : `最近 ${values.length} 期历史记录`,
    primaryLabel: metric.label,
    primaryUnit: metric.unit,
    secondaryLabel: '',
    secondaryUnit: '',
    warningThreshold: 0,
    points: observations.length
      ? observations.flatMap(({ date, value }) => value !== null && Number.isFinite(value) ? [{ timestamp: date, primary: value, secondary: 0 }] : [])
      : values.map((value, index) => ({ timestamp: `第 ${index + 1} 期`, primary: value, secondary: 0 }))
  }
})
const selectedTrendDrilldownDate = computed(() => {
  const date = selectedTrendPoint.value?.point.timestamp.slice(0, 10) ?? ''
  return isValidDateInput(date) ? date : ''
})
const selectedTrendDrilldownRecords = computed(() => {
  const date = selectedTrendDrilldownDate.value
  if (!date || !selectedTrendPoint.value) return []
  const seenMetricIds = new Set<string>()
  return selectedTrendPoint.value.series.flatMap(({ label, unit }) => {
    const metric = filteredSourceDataset.value.kpis.find(candidate => candidate.label === label && candidate.unit === unit)
    if (!metric || seenMetricIds.has(metric.id)) return []
    const observation = metric.observations?.find(candidate => candidate.date === date)
    if (!observation) return []
    seenMetricIds.add(metric.id)
    return [{
      metricId: metric.id,
      date,
      label: metric.label,
      valueDisplay: observation.value === null
        ? '暂无数据'
        : observation.value.toLocaleString('zh-CN', {
            maximumFractionDigits: metric.decimals ?? 2,
            minimumFractionDigits: metric.decimals ?? 0
          }),
      unit: metric.unit
    }]
  })
})
function selectTrendDrilldown(point: TrendPoint): void {
  const trend = displayedTrend.value
  selectedTrendPoint.value = {
    point: Object.freeze({ ...point }),
    series: [
      { label: trend.primaryLabel, unit: trend.primaryUnit },
      { label: trend.secondaryLabel, unit: trend.secondaryUnit }
    ].filter(({ label }) => Boolean(label))
  }
}
const selectedMetric = computed(() => derivedDatasetForRange.value.kpis.find(metric => metric.id === selectedMetricId.value))
const selectedMetricObservations = computed(() => getMetricTimeSeriesObservations(selectedMetric.value, activeDerivedDateRange.value))
const selectedMetricCsvExport = computed(() => buildMetricTimeSeriesCsv(selectedMetric.value, activeDerivedDateRange.value))
const dashboardCsvExportStatus = ref('')
const dashboardCsvSort = ref<'date-asc' | 'date-desc'>('date-asc')
const dashboardCsvExport = computed(() => buildDashboardObservationsCsv(derivedDatasetForRange.value.kpis, dashboardCsvSort.value))
watch(dashboardCsvExport, () => { dashboardCsvExportStatus.value = '' })
const selectedMetricFullHistory = computed(() => dataset.value.kpis.find(metric => metric.id === selectedMetricId.value))
const selectedMetricHasDatedObservations = computed(() => selectedMetricFullHistory.value?.observations?.some(({ date }) => isValidDateInput(date)) ?? false)
const metricComparisonPreviousRanges = ref<Record<string, MetricPeriodRange>>(loadMetricComparisonPreviousRanges())
const activeMetricComparisonPreviousRange = computed(() => metricComparisonPreviousRanges.value[metricComparisonRangeKey(String(dataset.value.id), selectedMetricId.value)])
const metricPeriodComparison = computed<MetricPeriodComparison | null>(() => {
  const metric = selectedMetricFullHistory.value
  if (!metric) return null
  const { startDate, endDate } = activeDerivedDateRange.value
  const previousRange = activeMetricComparisonPreviousRange.value
  const comparison = compareMetricPeriods(
    metric.observations ?? [],
    metric.aggregation,
    metric.cumulative,
    startDate,
    endDate,
    previousRange
  )
  if (!selectedMetricHasDatedObservations.value && hasValidMetricPeriodRange(comparison.currentRange) && hasValidMetricPeriodRange(comparison.previousRange)) {
    return { ...comparison, unavailableReason: '该指标暂无带日期的历史观测，无法进行周期对比。' }
  }
  return comparison
})
const selectedMetricAsOfDate = computed(() => {
  const latestObservationDate = selectedMetric.value?.observations
    ?.map(({ date }) => date)
    .filter(isValidDateInput)
    .sort()
    .at(-1)
  return latestObservationDate ?? (activeDerivedDateRange.value.endDate || undefined)
})
const activeGoalsOnDataset = computed(() => metricGoals.value.filter(goal => dataset.value.kpis.some(metric => metric.id === goal.metricId)))
const unfilteredScenarioDerivedMetrics = computed(() => {
  const ids = new Set(derivedMetricDefinitions.value.filter(item => item.scenarioId === dataset.value.id).map(item => item.id))
  return dataset.value.kpis.filter(metric => metric.derivedDefinitionId && ids.has(metric.derivedDefinitionId))
})
const scenarioDerivedMetrics = computed(() => {
  const ids = new Set(derivedMetricDefinitions.value.filter(item => item.scenarioId === dataset.value.id).map(item => item.id))
  return derivedDatasetForRange.value.kpis.filter(metric => metric.derivedDefinitionId && ids.has(metric.derivedDefinitionId))
})
const currentLocalDashboardSnapshot = computed(() => localDashboardSnapshots.value[0] ?? null)
const previousLocalDashboardSnapshot = computed(() => localDashboardSnapshots.value[1] ?? null)
const localSnapshotComparison = computed<DashboardSnapshotMetricComparison[]>(() => {
  const current = currentLocalDashboardSnapshot.value
  const previous = previousLocalDashboardSnapshot.value
  return current && previous ? compareDashboardSnapshots(current, previous) : []
})
const topKpiMetrics = computed(() => {
  const derivedIds = new Set(scenarioDerivedMetrics.value.map(metric => metric.id))
  return [...scenarioDerivedMetrics.value, ...derivedDatasetForRange.value.kpis.filter(metric => !derivedIds.has(metric.id))].slice(0, 4)
})
const derivedViewMetrics = computed<SnapshotMetric[]>(() => unfilteredScenarioDerivedMetrics.value.flatMap(metric => {
  const definition = derivedMetricDefinitions.value.find(item => item.id === metric.derivedDefinitionId)
  if (!definition) return []
  const result = currentMetricFormula(definition)
  const multiplier = definition.format === 'percent' ? 100 : 1
  return [{
    id: metric.id,
    column: metric.label,
    format: definition.format,
    currentValueMissing: result.value === null,
    summary: {
      currentValue: (result.value ?? 0) * multiplier,
      previousValue: result.previousValue === null ? null : result.previousValue * multiplier,
      changePercent: result.deltaPercent,
      currentLabel: '当前场景周期',
      previousLabel: '上一场景周期',
      trend: result.sparkline.flatMap((value, index) => value === null ? [] : [{ label: `第 ${index + 1} 期`, value: value * multiplier }])
    }
  }]
}))

function loadDerivedMetricDefinitions(): DerivedMetricDefinition[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(derivedMetricStorageKey) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter((item): item is DerivedMetricDefinition =>
      typeof item?.id === 'string' && typeof item.label === 'string' && typeof item.formula === 'string' &&
      ['number', 'currency', 'percent'].includes(item.format) && typeof item.scenarioId === 'string'
    )
  } catch {
    return []
  }
}

function loadBusinessEventStates(): Record<string, BusinessEventState> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(businessEventStorageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
    return Object.fromEntries(Object.entries(saved).map(([id, state]) => [id, normalizeBusinessEventState(state)]))
  } catch {
    return {}
  }
}

function loadBusinessEventDashboard(): DashboardDataset {
  try {
    const saved = localStorage.getItem(businessEventDashboardStorageKey)
    if (saved) return validateDashboardJson(saved).data ?? cloneScenarioDataset('smart-campus')
  } catch {
    // 无法读取浏览器存储时继续使用内置示例。
  }
  return cloneScenarioDataset('smart-campus')
}

function restoreBusinessEvents(source: DashboardDataset): DashboardDataset {
  return { ...source, businessEvents: normalizeBusinessEventState(source.businessEvents ?? savedBusinessEventStates[source.id]) }
}

function restoreTrendGoal(source: DashboardDataset): DashboardDataset {
  const dashboardId = String(source.id)
  const hasSavedConfig = Object.hasOwn(savedTrendGoals, dashboardId)
  const legacyGoal = isTrendGoalConfig(source.trend.goalLine) ? source.trend.goalLine : null
  const goal = hasSavedConfig ? savedTrendGoals[dashboardId] : legacyGoal
  const trend = { ...source.trend }
  if (goal) trend.goalLine = { ...goal }
  else delete trend.goalLine

  if (!hasSavedConfig && legacyGoal) {
    savedTrendGoals[dashboardId] = { ...legacyGoal }
    saveTrendGoalConfigs(savedTrendGoals)
  }
  return { ...source, trend }
}

function persistBusinessEventDashboard(): void {
  localStorage.setItem(businessEventDashboardStorageKey, JSON.stringify(withoutDerivedMetrics(dataset.value)))
}

function flushBusinessEventDashboardSave(): void {
  if (dashboardSnapshotSaveTimer) clearTimeout(dashboardSnapshotSaveTimer)
  if (dashboardSnapshotMaxWaitTimer) clearTimeout(dashboardSnapshotMaxWaitTimer)
  dashboardSnapshotSaveTimer = undefined
  dashboardSnapshotMaxWaitTimer = undefined
  try {
    persistBusinessEventDashboard()
  } catch {
    businessEventMessage.value = '浏览器未能保存仪表盘，请导出 HTML 或数据集备份。'
  }
}

function scheduleBusinessEventDashboardSave(): void {
  if (dashboardSnapshotSaveTimer) clearTimeout(dashboardSnapshotSaveTimer)
  dashboardSnapshotSaveTimer = setTimeout(flushBusinessEventDashboardSave, 400)
  if (!dashboardSnapshotMaxWaitTimer) {
    dashboardSnapshotMaxWaitTimer = setTimeout(flushBusinessEventDashboardSave, 2000)
  }
}

function scenarioIdFor(source: DashboardDataset): ScenarioId {
  return Object.hasOwn(SCENARIO_PRESETS, source.id) ? source.id as ScenarioId : 'smart-campus'
}

watch(dataset, () => {
  if (!comparisonNavigationInProgress && !presentationDataIsolation) scheduleBusinessEventDashboardSave()
}, { deep: true })

watch(() => dataset.value.businessEvents, state => {
  if (presentationDataIsolation) return
  savedBusinessEventStates[dataset.value.id] = normalizeBusinessEventState(state)
  try {
    localStorage.setItem(businessEventStorageKey, JSON.stringify(savedBusinessEventStates))
    if (!comparisonNavigationInProgress) persistBusinessEventDashboard()
  } catch {
    businessEventMessage.value = '浏览器未能保存业务事件，请导出 HTML 或数据集备份。'
  }
}, { deep: true })

onBeforeUnmount(() => {
  if (dashboardSnapshotSaveTimer || dashboardSnapshotMaxWaitTimer) flushBusinessEventDashboardSave()
})

async function openBusinessEvents(event?: BusinessEvent): Promise<void> {
  selectedBusinessEventId.value = event?.id ?? ''
  businessEventMessage.value = ''
  await nextTick()
  if (businessEventDialog.value && !businessEventDialog.value.open) businessEventDialog.value.showModal()
}

function locateBusinessEvent(event: BusinessEvent): void {
  const dates = calendarTrendPoints.value.map(point => point.date)
  if (!dates.length) {
    businessEventMessage.value = '当前趋势缺少日历日期，请先导入含 YYYY-MM-DD 日期的趋势数据。'
    return
  }
  if (!businessEventTrendCoversRange(dataset.value.trend.points, event.startDate, event.endDate)) {
    businessEventMessage.value = '当前趋势没有覆盖该事件日期的数据。'
    return
  }
  focusedBusinessEventId.value = event.id
  focusedTrendMetricId.value = ''
  selectedBusinessEventId.value = event.id
  businessEventMessage.value = ''
  businessEventDialog.value?.close()
}

function currentMetricFormula(definition: DerivedMetricDefinition, metrics: KpiMetric[] = dataset.value.kpis): FormulaEvaluation {
  return evaluateFormula(definition.formula, toFormulaMetrics(metrics))
}

function formulaEvaluation(metricId: string): FormulaEvaluation | undefined {
  const definition = derivedMetricDefinitions.value.find(item => item.id === metricId)
  return definition ? currentMetricFormula(definition, derivedDatasetForRange.value.kpis) : undefined
}

function derivedMetricDelta(metric: KpiMetric): number | null {
  return formulaEvaluation(metric.derivedDefinitionId ?? metric.id)?.deltaPercent ?? null
}

function derivedMetricDeltaClass(metric: KpiMetric): string {
  const delta = derivedMetricDelta(metric)
  return delta === null ? 'is-neutral' : delta < 0 ? 'is-negative' : ''
}

function formatDerivedMetricDelta(metric: KpiMetric): string {
  const delta = derivedMetricDelta(metric)
  return delta === null ? '—' : `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`
}

function formulaLabel(metricId: string): string {
  const definition = derivedMetricDefinitions.value.find(item => item.id === metricId)
  if (!definition) return ''
  const labels = new Map(dataset.value.kpis.map(metric => [metric.derivedDefinitionId ?? metric.id, metric.label]))
  return definition.formula.replace(/\{([^}]+)\}/g, (_reference, id: string) => labels.get(id) ?? `{${id}}`)
}

function formatDerivedValue(metric: KpiMetric): string {
  if (metric.value === null) return '—'
  return metric.value.toLocaleString('zh-CN', { maximumFractionDigits: metric.decimals ?? 2, minimumFractionDigits: metric.decimals ?? 0 })
}

function formatOperand(value: number | null | undefined): string {
  return value === null || value === undefined ? '暂无数据' : value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

function updateDerivedDateRange(field: keyof DerivedDateRange, event: Event): void {
  const input = event.target
  if (!(input instanceof HTMLInputElement)) return
  const value = isValidDateInput(input.value) ? input.value : ''
  const next = { ...activeDerivedDateRange.value, [field]: value }
  derivedDateRanges.value = { ...derivedDateRanges.value, [String(dataset.value.id)]: next }
  try {
    localStorage.setItem(derivedDateRangeStorageKey, JSON.stringify(derivedDateRanges.value))
  } catch {
    // The in-memory filter remains usable if browser storage is unavailable.
  }
}

function metricComparisonRangeKey(datasetId: string, metricId: string): string {
  return `${datasetId}:${metricId}`
}

function hasValidMetricPeriodRange(range: MetricPeriodRange | null): boolean {
  return Boolean(
    range &&
    isValidDateInput(range.startDate) &&
    isValidDateInput(range.endDate) &&
    range.startDate <= range.endDate
  )
}

function updateMetricComparisonPreviousDateRange(field: keyof MetricPeriodRange, event: Event): void {
  const input = event.target
  if (!(input instanceof HTMLInputElement) || !selectedMetricId.value) return
  const key = metricComparisonRangeKey(String(dataset.value.id), selectedMetricId.value)
  const currentRange = metricPeriodComparison.value?.previousRange ?? emptyDerivedDateRange
  const nextRange = { ...currentRange, [field]: isValidDateInput(input.value) ? input.value : '' }
  metricComparisonPreviousRanges.value = { ...metricComparisonPreviousRanges.value, [key]: nextRange }
  try {
    localStorage.setItem(metricComparisonPreviousRangesStorageKey, JSON.stringify(metricComparisonPreviousRanges.value))
  } catch {
  }
}

function resetMetricComparisonPreviousDateRange(): void {
  if (!selectedMetricId.value) return
  const { [metricComparisonRangeKey(String(dataset.value.id), selectedMetricId.value)]: _removed, ...remainingRanges } = metricComparisonPreviousRanges.value
  metricComparisonPreviousRanges.value = remainingRanges
  try {
    localStorage.setItem(metricComparisonPreviousRangesStorageKey, JSON.stringify(remainingRanges))
  } catch {
  }
}

function clearDerivedDateRange(): void {
  updateDerivedDateRangeValue(emptyDerivedDateRange)
}

function updateDerivedDateRangeValue(range: DerivedDateRange): void {
  derivedDateRanges.value = { ...derivedDateRanges.value, [String(dataset.value.id)]: { ...range } }
  try {
    localStorage.setItem(derivedDateRangeStorageKey, JSON.stringify(derivedDateRanges.value))
  } catch {
    // The in-memory filter remains usable if browser storage is unavailable.
  }
}

function downloadDashboardAnalysisSnapshot(): void {
  if (!dashboardPeriodComparisonOpen.value || isPresentationActive.value) return
  dashboardPeriodComparison.value?.downloadAnalysisSnapshot()
}

function isShareableScenarioId(value: unknown): value is ScenarioId {
  return typeof value === 'string' && Object.hasOwn(SCENARIO_PRESETS, value)
}

function isShareableMetricId(scenario: ScenarioId, value: unknown): value is string {
  return typeof value === 'string' && cloneScenarioDataset(scenario).kpis.some(metric => metric.id === value)
}

function isShareableDateRange(scenario: ScenarioId, range: DerivedDateRange): boolean {
  const { startDate, endDate } = range
  if (!startDate && !endDate) return true
  if ((startDate && !isValidDateInput(startDate)) || (endDate && !isValidDateInput(endDate))) return false
  if (startDate && endDate && startDate > endDate) return false
  const observationDates = cloneScenarioDataset(scenario).kpis.flatMap(metric =>
    (metric.observations ?? []).flatMap(({ date, value }) =>
      isValidDateInput(date) && typeof value === 'number' && Number.isFinite(value) ? [date] : [])
  )
  return observationDates.some(date => (!startDate || date >= startDate) && (!endDate || date <= endDate))
}

function restoreDashboardViewFromUrl(): void {
  const url = new URL(window.location.href)
  if (url.hash.startsWith('#dashboard-share=') || url.hash.startsWith('#dashboard-view=')) return
  const comparisonParamNames = ['comparisonMetricId', 'comparisonStartDate', 'comparisonEndDate']
  const hasMetricComparisonParams = comparisonParamNames.some(key => url.searchParams.has(key))
  const hasDashboardViewQuery = ['scenario', 'startDate', 'endDate', 'focusedTrendMetricId', ...comparisonParamNames].some(key => url.searchParams.has(key))
  if (!hasDashboardViewQuery) return
  dashboardViewLinkMessage.value = ''
  focusedBusinessEventId.value = ''
  focusedTrendMetricId.value = ''
  selectedBusinessEventId.value = ''
  const scenarios = url.searchParams.getAll('scenario')
  const scenario = scenarios[0]
  if (scenarios.length !== 1 || !isShareableScenarioId(scenario)) {
    if (dataset.value.id !== 'smart-campus') switchScenario('smart-campus')
    else activeScenario.value = 'smart-campus'
    updateDerivedDateRangeValue(emptyDerivedDateRange)
    dashboardViewLinkMessage.value = '链接中的场景无效，已显示默认场景。'
    return
  }
  const range = {
    startDate: url.searchParams.get('startDate') ?? '',
    endDate: url.searchParams.get('endDate') ?? ''
  }
  const validRange = url.searchParams.getAll('startDate').length <= 1 &&
    url.searchParams.getAll('endDate').length <= 1 && isShareableDateRange(scenario, range)
  const metricIds = url.searchParams.getAll('focusedTrendMetricId')
  const focusedMetricId = metricIds.length === 1 && isShareableMetricId(scenario, metricIds[0]) ? metricIds[0] : ''
  const comparisonMetricIds = url.searchParams.getAll('comparisonMetricId')
  const comparisonStartDates = url.searchParams.getAll('comparisonStartDate')
  const comparisonEndDates = url.searchParams.getAll('comparisonEndDate')
  const comparisonPreviousRange = { startDate: comparisonStartDates[0] ?? '', endDate: comparisonEndDates[0] ?? '' }
  const validMetricComparison = !hasMetricComparisonParams || (
    comparisonMetricIds.length === 1 &&
    isShareableMetricId(scenario, comparisonMetricIds[0]) &&
    comparisonStartDates.length === 1 &&
    comparisonEndDates.length === 1 &&
    isValidDateInput(comparisonPreviousRange.startDate) &&
    isValidDateInput(comparisonPreviousRange.endDate) &&
    comparisonPreviousRange.startDate <= comparisonPreviousRange.endDate &&
    isValidDateInput(range.startDate) &&
    isValidDateInput(range.endDate) &&
    range.startDate <= range.endDate &&
    validRange
  )
  if (dataset.value.id !== scenario) switchScenario(scenario)
  else activeScenario.value = scenario
  updateDerivedDateRangeValue(validRange ? range : emptyDerivedDateRange)
  focusedTrendMetricId.value = focusedMetricId
  if (hasMetricComparisonParams && validRange && validMetricComparison) {
    const metricId = comparisonMetricIds[0]!
    const key = metricComparisonRangeKey(scenario, metricId)
    metricComparisonPreviousRanges.value = { ...metricComparisonPreviousRanges.value, [key]: comparisonPreviousRange }
    try {
      localStorage.setItem(metricComparisonPreviousRangesStorageKey, JSON.stringify(metricComparisonPreviousRanges.value))
    } catch {
    }
    void openMetricDetail(metricId)
  }
  if (!validRange) dashboardViewLinkMessage.value = '链接中的日期范围无效或不适用于当前数据，已显示该场景的完整数据。'
  else if (hasMetricComparisonParams && !validMetricComparison) dashboardViewLinkMessage.value = '链接中的周期对比参数无效，已忽略对比设置。'
  else if (metricIds.length > 0 && !focusedMetricId) dashboardViewLinkMessage.value = '链接中的指标筛选无效，已忽略该筛选。'
}

async function copyDashboardViewLink(includeMetricComparison = false): Promise<void> {
  dashboardViewLinkMessage.value = ''
  const scenario = dataset.value.id
  if (!isShareableScenarioId(scenario)) {
    dashboardViewLinkMessage.value = '自定义或导入的仪表盘不能通过视图链接分享，请先选择内置场景。'
    return
  }
  const focusedMetricId = focusedTrendMetricId.value
  if (focusedMetricId && !isShareableMetricId(scenario, focusedMetricId)) {
    dashboardViewLinkMessage.value = '当前聚焦指标不属于内置场景，无法通过视图链接分享。'
    return
  }
  const range = activeDerivedDateRange.value
  if (!isShareableDateRange(scenario, range)) {
    dashboardViewLinkMessage.value = '当前日期范围无有效观测，请调整或清除日期筛选后重试。'
    return
  }
  const comparison = includeMetricComparison ? metricPeriodComparison.value : null
  if (includeMetricComparison && (
    !selectedMetricId.value ||
    !isShareableMetricId(scenario, selectedMetricId.value) ||
    !isValidDateInput(range.startDate) ||
    !isValidDateInput(range.endDate) ||
    !hasValidMetricPeriodRange(comparison?.previousRange ?? null)
  )) {
    dashboardViewLinkMessage.value = '当前周期对比范围无效，无法创建分享链接。'
    return
  }
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.username = ''
  url.password = ''
  url.searchParams.set('scenario', scenario)
  if (range.startDate) url.searchParams.set('startDate', range.startDate)
  if (range.endDate) url.searchParams.set('endDate', range.endDate)
  if (focusedMetricId) url.searchParams.set('focusedTrendMetricId', focusedMetricId)
  if (includeMetricComparison && comparison) {
    url.searchParams.set('comparisonMetricId', selectedMetricId.value)
    url.searchParams.set('comparisonStartDate', comparison.previousRange!.startDate)
    url.searchParams.set('comparisonEndDate', comparison.previousRange!.endDate)
  }
  dashboardViewLinkBusy.value = true
  let copied = false
  try {
    await navigator.clipboard.writeText(url.toString())
    copied = true
  } catch {
    const field = document.createElement('textarea')
    const previousFocus = document.activeElement
    field.value = url.toString()
    field.style.position = 'fixed'
    field.style.opacity = '0'
    field.readOnly = true
    try {
      document.body.append(field)
      field.select()
      copied = document.execCommand('copy')
    } catch {
      copied = false
    } finally {
      field.remove()
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true })
    }
  } finally {
    dashboardViewLinkBusy.value = false
  }
  dashboardViewLinkMessage.value = copied ? '视图链接已复制。' : '复制失败，请检查浏览器剪贴板权限后重试。'
}

function derivedChartSeries(metric: KpiMetric): Array<{ date: string; value: number | null }> {
  if (metric.observations) return metric.observations
  return metric.sparkline.map((value, index) => ({ date: `period-${index + 1}`, value: Number.isFinite(value) ? value : null }))
}

function derivedChartObservations(metric: KpiMetric): DerivedChartPoint[] {
  const series = derivedChartSeries(metric)
  const finiteValues = series.flatMap(point => typeof point.value === 'number' && Number.isFinite(point.value) ? [point.value] : [])
  if (!finiteValues.length) return []
  const min = Math.min(...finiteValues)
  const max = Math.max(...finiteValues)
  const xForIndex = (index: number) => series.length < 2 ? 160 : 8 + index / (series.length - 1) * 304
  const yForValue = (value: number) => max === min ? 46 : 80 - (value - min) / (max - min) * 68
  return series.flatMap((point, index) => typeof point.value === 'number' && Number.isFinite(point.value)
    ? [{ date: point.date, value: point.value, x: xForIndex(index), y: yForValue(point.value) }]
    : [])
}

function derivedChartLines(metric: KpiMetric): string[] {
  const series = derivedChartSeries(metric)
  const finiteValues = series.flatMap(point => typeof point.value === 'number' && Number.isFinite(point.value) ? [point.value] : [])
  if (finiteValues.length < 2) return []
  const min = Math.min(...finiteValues)
  const max = Math.max(...finiteValues)
  const xForIndex = (index: number) => series.length < 2 ? 160 : 8 + index / (series.length - 1) * 304
  const yForValue = (value: number) => max === min ? 46 : 80 - (value - min) / (max - min) * 68
  const lines: string[] = []
  let segment: string[] = []
  const flush = () => {
    if (segment.length > 1) lines.push(segment.join(' '))
    segment = []
  }
  series.forEach((point, index) => {
    if (typeof point.value !== 'number' || !Number.isFinite(point.value)) {
      flush()
      return
    }
    segment.push(`${xForIndex(index)},${yForValue(point.value)}`)
  })
  flush()
  return lines
}

function saveDerivedMetric(draft: { label: string; formula: string; format: DerivedMetricFormat }): void {
  const label = draft.label.trim()
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'metric'
  let id = `derived-${slug}`
  let suffix = 2
  while (derivedMetricDefinitions.value.some(item => item.id === id) || dataset.value.kpis.some(metric => metric.id === id)) {
    id = `derived-${slug}-${suffix}`
    suffix += 1
  }
  const definition: DerivedMetricDefinition = { id, label, formula: draft.formula, format: draft.format, scenarioId: String(dataset.value.id) }
  derivedMetricDefinitions.value = [...derivedMetricDefinitions.value, definition]
  localStorage.setItem(derivedMetricStorageKey, JSON.stringify(derivedMetricDefinitions.value))
  dataset.value = withDerivedMetrics(dataset.value, derivedMetricDefinitions.value)
  formulaBuilderOpen.value = false
}
const metricRules = computed(() => dataset.value.metricThresholds ?? [])
const annotationList = computed(() => dataset.value.annotations ?? [])
const consecutiveMissing = ref<Record<string, number>>({})
const alertTransitions = ref<Array<{ timestamp: string; label: string; from: MetricAlertStatus; to: MetricAlertStatus; reason: string }>>([])
let statusScenario = dataset.value.id

watch(() => dataset.value.kpis, (metrics) => {
  for (const rule of metricRules.value.filter(item => item.type === 'missing-data')) {
    const metric = metrics.find(item => item.id === rule.metricId)
    const missing = !metric || metric.value === null || !Number.isFinite(metric.value)
    consecutiveMissing.value[rule.metricId] = missing ? (consecutiveMissing.value[rule.metricId] ?? 0) + 1 : 0
  }
}, { deep: true, immediate: true })

const metricAlertViews = computed<Record<string, { metricId: string; label: string; status: MetricAlertStatus; reason: string }>>(() => {
  const metricsById = new Map(derivedDatasetForRange.value.kpis.map(metric => [metric.id, metric]))
  const ids = new Set([...metricsById.keys(), ...metricRules.value.map(rule => rule.metricId)])
  const views: Record<string, { metricId: string; label: string; status: MetricAlertStatus; reason: string }> = {}
  for (const metricId of ids) {
    const metric = metricsById.get(metricId)
    const rule = metricRules.value.find(item => item.metricId === metricId)
    if (!rule) {
      if (metric) views[metricId] = { metricId, label: metric.label, status: 'healthy', reason: '尚未设置阈值。' }
      continue
    }
    const result = evaluateMetricThreshold(rule, metric?.value, {
      deltaPercent: metric?.deltaPercent,
      missingCount: consecutiveMissing.value[metricId] ?? (metric ? 0 : 1),
      unit: metric?.unit
    })
    views[metricId] = { metricId, label: metric?.label ?? metricId, ...result }
  }
  return views
})

const activeAlerts = computed(() => Object.values(metricAlertViews.value)
  .filter(view => view.status !== 'healthy')
  .map(view => {
    const metric = derivedDatasetForRange.value.kpis.find(item => item.id === view.metricId)
    const latestObservation = metric?.observations
      ?.filter(observation => /^\d{4}-\d{2}-\d{2}/.test(observation.date))
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1)
    return {
      ...view,
      value: metric?.value ?? null,
      unit: metric?.unit ?? '',
      observationDate: latestObservation?.date,
      observationValue: latestObservation?.value
    }
  }))
const overallAlertStatus = computed<MetricAlertStatus>(() => activeAlerts.value.some(view => view.status === 'critical') ? 'critical' : activeAlerts.value.length ? 'warning' : 'healthy')
const activeAlertCount = computed(() => activeAlerts.value.length)
const topAlertReason = computed(() => activeAlerts.value.find(view => view.status === overallAlertStatus.value)?.reason ?? '')
const latestAlertTransition = computed(() => {
  const transition = alertTransitions.value[0]
  if (!transition) return ''
  const time = new Date(transition.timestamp).toISOString().slice(11, 19)
  return `${time} UTC · ${transition.label}状态由${alertStatusLabels[transition.from]}变为${alertStatusLabels[transition.to]}：${transition.reason}`
})

watch(metricAlertViews, (next, previous) => {
  if (dataset.value.id !== statusScenario) {
    statusScenario = dataset.value.id
    alertTransitions.value = []
    return
  }
  if (!previous) return
  for (const [metricId, current] of Object.entries(next)) {
    const before = previous[metricId]
    if (!before || before.status === current.status) continue
    alertTransitions.value.unshift({
      timestamp: new Date().toISOString(),
      label: current.label,
      from: before.status,
      to: current.status,
      reason: current.reason
    })
    alertTransitions.value = alertTransitions.value.slice(0, 8)
  }
}, { deep: true })

const quickScenarios: Array<{ id: ScenarioId; label: string }> = [
  { id: 'smart-campus', label: '智慧生态园区' },
  { id: 'ai-compute', label: 'AI 算力集群' },
  { id: 'supply-chain', label: '供应链' },
  { id: 'finance', label: '市场风险' },
  { id: 'agent-eval', label: '智能体评测' },
  { id: 'revenue-example', label: '收入与成本目标' }
]

const presentationDashboards = computed(() => {
  const original = presentationSnapshot.value?.dataset
  const dashboards = quickScenarios.map(({ id, label }) => ({
    id: String(id),
    label,
    original: original?.id === id
  }))
  if (original && !Object.hasOwn(SCENARIO_PRESETS, original.id)) {
    dashboards.unshift({ id: String(original.id), label: original.title, original: true })
  }
  return dashboards
})
const presentationPosition = computed(() => `${presentationIndex.value + 1} / ${presentationDashboards.value.length}`)
const presentationScopeText = computed(() => {
  const { startDate, endDate } = activeDerivedDateRange.value
  if (!startDate && !endDate) return reportDateRange()
  return `${startDate || '不限'} 至 ${endDate || '不限'}`
})

const comparisonDashboards = computed(() => {
  const activeDashboard = JSON.parse(JSON.stringify(dataset.value)) as DashboardDataset
  const dashboards = quickScenarios.map(({ id }) => id === activeDashboard.id
    ? activeDashboard
    : cloneScenarioDataset(id))
  if (!Object.hasOwn(SCENARIO_PRESETS, activeDashboard.id)) dashboards.unshift(activeDashboard)
  return dashboards
})

const liveClock = ref<string>('10:15:00 UTC')
const advanced = computed(()=>dataset.value.advanced ?? cloneScenarioDataset('smart-campus').advanced!)

function reportDateRange(): string {
  const points = displayedTrend.value.points
  const first = points[0]?.timestamp
  const last = points.at(-1)?.timestamp
  const snapshotDate = dataset.value.updatedAt.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
    ?? new Date().toISOString().slice(0, 10)
  if (!first || !last) return `数据日期：${snapshotDate}`

  const firstDate = first.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
  const lastDate = last.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
  if (firstDate && lastDate) return `${first.replace('T', ' ')} 至 ${last.replace('T', ' ')}`

  const timeOnly = (label: string) => /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(label)
  if (timeOnly(first) && timeOnly(last)) return `${snapshotDate} ${first} 至 ${snapshotDate} ${last}`

  return `数据日期：${snapshotDate}（${first} 至 ${last}）`
}

function createDashboardShareDraft(): DashboardShareSnapshotDraft {
  const shareDataset = JSON.parse(JSON.stringify(dataset.value)) as DashboardDataset
  const rangedDerivedMetrics = new Map(scenarioDerivedMetrics.value.map(metric => [metric.id, metric]))
  shareDataset.kpis = shareDataset.kpis.map(metric => rangedDerivedMetrics.get(metric.id) ?? metric)
  shareDataset.trend = JSON.parse(JSON.stringify(displayedTrend.value)) as TrendSeriesConfig
  return {
    dateRange: reportDateRange(),
    refreshStatus: liveStreamEnabled.value ? streamStatus.value : 'static',
    dataset: shareDataset,
    theme: themeMode.value,
    layout: layoutEditor.value?.getLayout() ?? defaultLayout(String(dataset.value.id)),
    filters: {
      selectedMetricIds: dataset.value.kpis.map(metric => metric.id),
      ...(hasDerivedDateRange.value ? { derivedDateRange: { ...activeDerivedDateRange.value } } : {}),
      ...(focusedTrendMetricId.value ? { focusedTrendMetricId: focusedTrendMetricId.value } : {}),
      ...(focusedBusinessEventId.value ? { focusedBusinessEventId: focusedBusinessEventId.value } : {})
    }
  }
}

async function saveLocalDashboardSnapshot(): Promise<void> {
  if (localSnapshotSaveBusy.value) return
  localSnapshotSaveBusy.value = true
  localSnapshotMessage.value = '正在保存本地快照…'

  try {
    const dashboardId = String(dataset.value.id)
    const snapshot = createDashboardSnapshot({
      dashboardId,
      title: dataset.value.title,
      filters: { ...activeDerivedDateRange.value },
      metrics: topKpiMetrics.value.map(metric => ({
        id: metric.id,
        label: metric.label,
        unit: metric.unit,
        value: metric.value !== null && Number.isFinite(metric.value) ? metric.value : null
      }))
    })
    localDashboardSnapshots.value = readDashboardSnapshots(dashboardId)
    await nextTick()
    if (localSnapshotDialog.value && !localSnapshotDialog.value.open) localSnapshotDialog.value.showModal()

    localDashboardSnapshots.value = saveDashboardSnapshot(snapshot)
    localSnapshotMessage.value = localDashboardSnapshots.value.length > 1
      ? '本地快照已保存，已显示最近两次存档的指标对比。'
      : '本地快照已保存。这是该仪表盘的首次存档，再次保存后即可比较指标变化。'
  } catch (error) {
    localSnapshotMessage.value = error instanceof Error ? error.message : '本地快照保存失败，请稍后重试。'
  } finally {
    localSnapshotSaveBusy.value = false
  }
}

function formatLocalSnapshotTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function formatLocalSnapshotRange(snapshot: DashboardSnapshot): string {
  const { startDate, endDate } = snapshot.filters
  if (!startDate && !endDate) return '全部日期'
  if (!startDate) return `截至 ${endDate}`
  if (!endDate) return `从 ${startDate} 起`
  return `${startDate} 至 ${endDate}`
}

function formatLocalSnapshotValue(value: number | null, unit: string): string {
  if (value === null || !Number.isFinite(value)) return '暂无数据'
  const formatted = value.toLocaleString('zh-CN', { maximumFractionDigits: 4 })
  return unit ? `${formatted} ${unit}` : formatted
}

function formatLocalSnapshotDelta(value: number | null, unit: string): string {
  if (value === null || !Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  const formatted = Math.abs(value).toLocaleString('zh-CN', { maximumFractionDigits: 4 })
  return `${sign}${formatted}${unit ? ` ${unit}` : ''}`
}

function localSnapshotStatusLabel(status: DashboardSnapshotComparisonStatus): string {
  const labels: Record<DashboardSnapshotComparisonStatus, string> = {
    increased: '上升',
    decreased: '下降',
    unchanged: '无变化',
    unavailable: '不可比较',
    new: '新增'
  }
  return labels[status]
}

async function openLocalDashboardSnapshotComparison(): Promise<void> {
  localDashboardSnapshots.value = readDashboardSnapshots(String(dataset.value.id))
  localSnapshotMessage.value = ''
  await nextTick()
  if (localSnapshotDialog.value && !localSnapshotDialog.value.open) localSnapshotDialog.value.showModal()
}

async function openDashboardSnapshotPanel(): Promise<void> {
  dashboardShareDraft.value = createDashboardShareDraft()
  dashboardShareMessage.value = ''
  await nextTick()
  if (dashboardSnapshotDialog.value && !dashboardSnapshotDialog.value.open) dashboardSnapshotDialog.value.showModal()
}

function refreshDashboardShareSnapshots(): void {
  dashboardShareSnapshots.value = loadManagedDashboardShares().map(share => share.snapshot)
}

async function publishDashboardShareSnapshot(snapshot: DashboardShareSnapshot): Promise<void> {
  dashboardShareBusyAction.value = 'publish'
  dashboardShareMessage.value = ''
  try {
    await publishDashboardShare(snapshot)
    refreshDashboardShareSnapshots()
    dashboardShareMessage.value = '只读分享链接已创建。'
  } catch (error) {
    dashboardShareMessage.value = error instanceof Error ? error.message : '创建分享链接失败，请稍后重试。'
  } finally {
    dashboardShareBusyAction.value = null
  }
}

async function updateDashboardShareSnapshot(snapshot: DashboardShareSnapshot): Promise<void> {
  dashboardShareBusyAction.value = 'update'
  dashboardShareMessage.value = ''
  try {
    if (!await updateDashboardShare(snapshot)) throw new Error('无法管理此分享链接，请使用创建链接的浏览器操作。')
    refreshDashboardShareSnapshots()
    dashboardShareMessage.value = '只读分享链接已更新。'
  } catch (error) {
    dashboardShareMessage.value = error instanceof Error ? error.message : '更新分享链接失败，请稍后重试。'
  } finally {
    dashboardShareBusyAction.value = null
  }
}

async function duplicateDashboardShareSnapshot(snapshot: DashboardShareSnapshot): Promise<void> {
  dashboardShareBusyAction.value = 'duplicate'
  dashboardShareMessage.value = ''
  try {
    await publishDashboardShare(snapshot)
    refreshDashboardShareSnapshots()
    dashboardShareMessage.value = '已创建新的只读分享链接。'
  } catch (error) {
    dashboardShareMessage.value = error instanceof Error ? error.message : '创建分享链接失败，请稍后重试。'
  } finally {
    dashboardShareBusyAction.value = null
  }
}

async function revokeDashboardShareSnapshot(id: string): Promise<void> {
  dashboardShareBusyAction.value = 'revoke'
  dashboardShareMessage.value = ''
  try {
    if (!await revokeDashboardShare(id)) throw new Error('无法管理此分享链接，请使用创建链接的浏览器操作。')
    refreshDashboardShareSnapshots()
    dashboardShareMessage.value = '分享链接已撤销。'
  } catch (error) {
    dashboardShareMessage.value = error instanceof Error ? error.message : '撤销分享链接失败，请稍后重试。'
  } finally {
    dashboardShareBusyAction.value = null
  }
}

async function syncDashboardShareRoute(): Promise<void> {
  const requestId = ++dashboardShareLoadRequest
  dashboardShareRoute.value = window.location.hash.startsWith('#dashboard-share=')
  dashboardShareSnapshot.value = null
  dashboardShareLoading.value = dashboardShareRoute.value
  if (!dashboardShareRoute.value) {
    csvScorecardsOpen.value = window.location.hash.startsWith('#dashboard-view=')
    restoreDashboardViewFromUrl()
    return
  }
  csvScorecardsOpen.value = false

  const shareId = dashboardShareIdFromUrl(window.location.hash)
  if (!shareId) {
    dashboardShareLoading.value = false
    return
  }

  try {
    const snapshot = await readDashboardShare(shareId)
    if (requestId !== dashboardShareLoadRequest) return
    dashboardShareSnapshot.value = snapshot
  } catch {
    if (requestId !== dashboardShareLoadRequest) return
    dashboardShareSnapshot.value = null
  } finally {
    if (requestId === dashboardShareLoadRequest) dashboardShareLoading.value = false
  }
}

async function openPdfExport(): Promise<void> {
  await nextTick()
  const slots = cockpitDomRef.value?.querySelectorAll<HTMLElement>('.dashboard-grid .dashboard-slot') ?? []
  const charts = Array.from(slots).flatMap(slot => {
    const id = slot.dataset.cardId
    const kind = slot.dataset.card as ChartKind | undefined
    const chart = slot.querySelector<HTMLElement>('.chart-slot')
    if (!id || !kind || !chart || !chart.innerHTML.trim()) return []

    const copy = chart.cloneNode(true) as HTMLElement
    copy.querySelectorAll('[data-snapshot-exclude]').forEach(element => element.remove())
    const name = kind === 'trend' ? displayedTrend.value.primaryLabel : chartNames[kind]
    return [{ id, name, description: `当前仪表盘中的${name}图表。`, html: copy.innerHTML }]
  })

  pdfReport.value = {
    title: dataset.value.title,
    dateRange: reportDateRange(),
    metricNames: [...new Set([...dataset.value.kpis.map(metric => metric.label), displayedTrend.value.primaryLabel, displayedTrend.value.secondaryLabel].filter(Boolean))],
    charts,
    scenario: quickScenarios.find(preset => preset.id === activeScenario.value)?.label
  }
  pdfExportOpen.value = true
}

function chartProps(kind:ChartKind):Record<string,unknown>{
  const a=advanced.value
  const focusedAlert = metricAlertViews.value[focusedTrendMetricId.value]
  if(kind==='goal')return {goals:metricGoals.value,metrics:dataset.value.kpis}
  if(kind==='rose')return {title:dataset.value.roseTitle,subtitle:dataset.value.roseSubtitle,sectors:dataset.value.roseSectors}
  if(kind==='alerts')return {title:dataset.value.alertsTitle,alerts:dataset.value.alerts}
  if(kind==='spatial')return {title:dataset.value.spatialTitle,subtitle:dataset.value.spatialSubtitle,columns:dataset.value.spatialColumns,cells:dataset.value.spatialCells}
  if(kind==='trend')return {
    config: displayedTrend.value,
    singleSeries: Boolean(focusedIndependentMetric.value),
    goalEditable: !focusedIndependentMetric.value,
    alertState: focusedAlert?.status ?? overallAlertStatus.value,
    alertReason: focusedAlert?.reason ?? (activeAlertCount.value ? `${topAlertReason.value}，有 ${activeAlertCount.value} 项指标告警。` : '所有已配置的指标阈值均正常。'),
    annotations: annotationList.value,
    events: businessEvents.value.events,
    eventsHidden: businessEvents.value.hidden,
    metricIds: focusedIndependentMetric.value ? [focusedIndependentMetric.value.id] : businessEventMetrics.value.map(metric => metric.id),
    thresholdRules: metricRules.value,
    focusedMetricId: focusedTrendMetricId.value,
    imageTimeRange: reportDateRange(),
    imageFilters: [
      `场景：${dataset.value.title}`,
      ...(focusedBusinessEvent.value ? [`业务事件：${focusedBusinessEvent.value.title}（${focusedBusinessEvent.value.startDate} 至 ${focusedBusinessEvent.value.endDate}）`] : []),
      ...(focusedTrendMetricId.value ? [`聚焦指标：${dataset.value.kpis.find(metric => metric.id === focusedTrendMetricId.value)?.label ?? focusedTrendMetricId.value}`] : [])
    ]
  }
  if(kind==='sankey')return {links:a.flows}
  if(kind==='radar')return {dimensions:a.dimensions,series:a.series}
  if(kind==='flame')return {spans:a.spans}
  if(kind==='topology')return {nodes:a.nodes,edges:a.edges}
  if(kind==='box')return {distributions:a.distributions}
  return {gauges:a.gauges}
}

function saveTrendGoal(goal: TrendGoalConfig | null): void {
  if (focusedIndependentMetric.value) return
  const dashboardId = String(dataset.value.id)
  savedTrendGoals[dashboardId] = goal ? { ...goal } : null
  saveTrendGoalConfigs(savedTrendGoals)

  const trend = { ...dataset.value.trend }
  if (goal) trend.goalLine = { ...goal }
  else delete trend.goalLine
  dataset.value = { ...dataset.value, trend }
}

const themeOrder = Object.keys(themes) as ThemeMode[]
const scaleModeLabels: Record<ScaleMode, string> = { fit: '适配', fill: '铺满', scroll: '滚动' }
const telemetryStatusLabels: Record<ConnectionStatus, string> = {
  connecting: '连接中',
  live: '实时',
  fallback: '模拟数据',
  stopped: '已停止'
}
const alertStatusLabels: Record<MetricAlertStatus, string> = { healthy: '正常', warning: '警告', critical: '严重' }
watch(palette, next => {
  for (const key of Object.keys(paletteTokens) as (keyof Palette)[]) {
    if(next[key]) document.documentElement.style.setProperty(key, next[key]!)
    else document.documentElement.style.removeProperty(key)
  }
}, { deep: true })

function syncDocumentTheme(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme)
  }
}

watch(themeMode, (next) => syncDocumentTheme(next), { immediate: true })

function switchScenario(id: ScenarioId): void {
  activeScenario.value = id
  selectedTrendPoint.value = null
  focusedBusinessEventId.value = ''
  focusedTrendMetricId.value = ''
  selectedBusinessEventId.value = ''
  dataset.value = withDerivedMetrics(restoreTrendGoal(restoreBusinessEvents(cloneScenarioDataset(id))), derivedMetricDefinitions.value)
}

async function enterPresentation(): Promise<void> {
  if (presentationMode.value || cardPresentationMode.value) return
  flushBusinessEventDashboardSave()
  const currentIndex = quickScenarios.findIndex(({ id }) => id === dataset.value.id)
  presentationSnapshot.value = {
    dataset: JSON.parse(JSON.stringify(dataset.value)) as DashboardDataset,
    activeScenario: activeScenario.value,
    editMode: editMode.value,
    scaleMode: scaleMode.value,
    focusedBusinessEventId: focusedBusinessEventId.value,
    focusedTrendMetricId: focusedTrendMetricId.value,
    selectedBusinessEventId: selectedBusinessEventId.value,
    selectedMetricId: selectedMetricId.value
  }
  presentationDataIsolation = true
  presentationFullscreenToggle = () => autoScaleStage.value?.toggleFullscreen()
  presentationIndex.value = Math.max(0, presentationDashboards.value.findIndex(({ id }) => id === String(dataset.value.id)))
  if (currentIndex < 0 && presentationIndex.value < 0) presentationIndex.value = 0
  presentationMode.value = true
  drawerOpen.value = false
  await nextTick()
  await requestPresentationFullscreen()
}

function requestPresentationFullscreen(): Promise<void> {
  const request = Promise.resolve(presentationFullscreenToggle?.())
  presentationFullscreenRequest = request
  return request.finally(() => {
    if (presentationFullscreenRequest === request) presentationFullscreenRequest = undefined
  })
}

function showPresentationDashboard(id: string): void {
  const snapshot = presentationSnapshot.value
  if (snapshot && id === String(snapshot.dataset.id)) {
    dataset.value = JSON.parse(JSON.stringify(snapshot.dataset)) as DashboardDataset
    activeScenario.value = snapshot.activeScenario
    focusedBusinessEventId.value = snapshot.focusedBusinessEventId
    focusedTrendMetricId.value = snapshot.focusedTrendMetricId
    selectedBusinessEventId.value = snapshot.selectedBusinessEventId
    selectedMetricId.value = snapshot.selectedMetricId
    return
  }
  if (Object.hasOwn(SCENARIO_PRESETS, id)) switchScenario(id as ScenarioId)
}

function navigatePresentation(direction: -1 | 1): void {
  const dashboards = presentationDashboards.value
  if (!presentationMode.value || dashboards.length < 2) return
  presentationIndex.value = (presentationIndex.value + direction + dashboards.length) % dashboards.length
  const dashboard = dashboards[presentationIndex.value]
  if (dashboard) showPresentationDashboard(dashboard.id)
}

async function exitPresentation(): Promise<void> {
  if (!presentationMode.value || presentationExitInProgress) return
  presentationExitInProgress = true
  if (presentationFullscreenRequest) await presentationFullscreenRequest
  if (presentationFullscreenActive.value || (typeof document !== 'undefined' && document.fullscreenElement)) {
    await presentationFullscreenToggle?.()
  }
  const snapshot = presentationSnapshot.value
  if (snapshot) {
    dataset.value = snapshot.dataset
    activeScenario.value = snapshot.activeScenario
    editMode.value = snapshot.editMode
    scaleMode.value = snapshot.scaleMode
    focusedBusinessEventId.value = snapshot.focusedBusinessEventId
    focusedTrendMetricId.value = snapshot.focusedTrendMetricId
    selectedBusinessEventId.value = snapshot.selectedBusinessEventId
    selectedMetricId.value = snapshot.selectedMetricId
  }
  presentationMode.value = false
  presentationSnapshot.value = null
  presentationIndex.value = 0
  drawerOpen.value = false
  await nextTick()
  presentationEndedSignal.value += 1
  presentationDataIsolation = false
  presentationFullscreenActive.value = false
  presentationFullscreenToggle = undefined
  presentationExitInProgress = false
}

async function enterCardPresentation(): Promise<void> {
  if (presentationMode.value || cardPresentationMode.value) return
  cardPresentationEditModeSnapshot = editMode.value
  editMode.value = false
  drawerOpen.value = false
  cardPresentationMode.value = true
  presentationFullscreenToggle = () => autoScaleStage.value?.toggleFullscreen()
  await nextTick()
  await requestPresentationFullscreen()
}

async function exitCardPresentation(): Promise<void> {
  if (!cardPresentationMode.value || presentationExitInProgress) return
  presentationExitInProgress = true
  if (presentationFullscreenRequest) await presentationFullscreenRequest
  if (presentationFullscreenActive.value || (typeof document !== 'undefined' && document.fullscreenElement)) {
    await presentationFullscreenToggle?.()
  }
  const restoreEditMode = cardPresentationEditModeSnapshot
  cardPresentationEditModeSnapshot = undefined
  cardPresentationMode.value = false
  if (restoreEditMode !== undefined) editMode.value = restoreEditMode
  drawerOpen.value = false
  await nextTick()
  presentationEndedSignal.value += 1
  presentationFullscreenActive.value = false
  presentationFullscreenToggle = undefined
  presentationExitInProgress = false
}

function openDashboardNotes(): void {
  dashboardNotesSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function handleFullscreenChange(active: boolean): void {
  presentationFullscreenActive.value = active
  if (active || presentationExitInProgress) return
  if (cardPresentationMode.value) void exitCardPresentation()
  else if (presentationMode.value) void exitPresentation()
}

function navigateComparisonDashboard(id: string): void {
  if (id === String(dataset.value.id)) {
    dashboardComparisonOpen.value = false
    return
  }
  if (Object.hasOwn(SCENARIO_PRESETS, id)) {
    flushBusinessEventDashboardSave()
    comparisonNavigationInProgress = true
    switchScenario(id as ScenarioId)
    void nextTick(() => { comparisonNavigationInProgress = false })
  }
  dashboardComparisonOpen.value = false
}

function hasGoal(metricId: string): boolean {
  return metricGoals.value.some(goal => goal.metricId === metricId)
}

function goalsFor(metricId: string): MetricGoal[] {
  return metricGoals.value.filter(goal => goal.metricId === metricId)
}

function goalObservationsFor(metricId: string): KpiMetric['observations'] {
  return dataset.value.kpis.find(metric => metric.id === metricId)?.observations
}

function goalAsOfDateFor(metric: KpiMetric): string | undefined {
  const latestObservationDate = metric.observations
    ?.map(({ date }) => date)
    .filter(isValidDateInput)
    .sort()
    .at(-1)
  return latestObservationDate ?? (activeDerivedDateRange.value.endDate || undefined)
}

function exportSelectedMetricCsv(): void {
  const metric = selectedMetric.value
  const csv = selectedMetricCsvExport.value.csv
  if (!metric || !csv) return
  const metricName = metric.label.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'metric'
  const { startDate, endDate } = activeDerivedDateRange.value
  const filename = `metricdeck-${metricName.slice(0, 80)}-${startDate || 'all'}_${endDate || 'all'}.csv`
  triggerFileDownload(filename, csv, 'text/csv;charset=utf-8')
}

function exportDashboardCsv(): void {
  const csvExport = dashboardCsvExport.value
  if (!csvExport) return
  const dashboardName = dataset.value.title.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'dashboard'
  const { startDate, endDate } = activeDerivedDateRange.value
  const filename = `metricdeck-${dashboardName}-${startDate || 'all'}_${endDate || 'all'}.csv`
  triggerFileDownload(filename, csvExport.csv, 'text/csv;charset=utf-8')
  dashboardCsvExportStatus.value = `已下载 ${csvExport.rowCount} 条看板观测记录。`
}

function buildDashboardObservationsCsv(metrics: KpiMetric[], sort: 'date-asc' | 'date-desc'): { csv: string; rowCount: number } | null {
  const rows = metrics.flatMap(metric => (metric.observations ?? [])
    .filter(({ date }) => isValidDateInput(date))
    .map(({ date, value }) => ({ date, metric: metric.label, value, unit: metric.unit })))
    .sort((left, right) => (sort === 'date-asc' ? 1 : -1) * left.date.localeCompare(right.date) || left.metric.localeCompare(right.metric, 'zh-CN'))

  if (!rows.length) return null

  const csvRows = [
    ['日期', '指标', '指标值', '单位'],
    ...rows.map(({ date, metric, value, unit }) => [
      escapeDashboardCsvTextField(date),
      escapeDashboardCsvTextField(metric),
      value !== null && Number.isFinite(value) ? String(value) : '',
      escapeDashboardCsvTextField(unit)
    ])
  ]
  const csv = csvRows.map(row => row.map(escapeDashboardCsvField).join(',')).join('\r\n')
  return { csv: `\uFEFF${csv}`, rowCount: rows.length }
}

function escapeDashboardCsvTextField(value: string): string {
  return /^[\s\uFEFF]*[=+\-@]/u.test(value) ? `'${value}` : value
}

function escapeDashboardCsvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

async function openMetricDetail(metricId: string): Promise<void> {
  selectedMetricId.value = metricId
  await nextTick()
  if (metricDetailDialog.value && !metricDetailDialog.value.open) metricDetailDialog.value.showModal()
}

function formatMetricPeriodValue(value: number | null, metric: KpiMetric): string {
  if (value === null || !Number.isFinite(value)) return '暂无数据'
  const decimals = metric.decimals ?? 2
  const formatted = value.toLocaleString('zh-CN', { maximumFractionDigits: decimals, minimumFractionDigits: metric.decimals ?? 0 })
  return metric.unit ? `${formatted} ${metric.unit}` : formatted
}

function formatMetricPeriodDifference(value: number | null, metric: KpiMetric): string {
  if (value === null || !Number.isFinite(value)) return '—'
  const decimals = metric.decimals ?? 2
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  const formatted = Math.abs(value).toLocaleString('zh-CN', { maximumFractionDigits: decimals, minimumFractionDigits: metric.decimals ?? 0 })
  return `${sign}${formatted}${metric.unit ? ` ${metric.unit}` : ''}`
}

function formatMetricPeriodPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${Math.abs(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}%`
}

async function openAlertTrend(metricId: string): Promise<void> {
  focusedBusinessEventId.value = ''
  focusedTrendMetricId.value = metricId
  await nextTick()
  cockpitDomRef.value?.querySelector<HTMLElement>('.dashboard-slot[data-card="trend"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function closeMetricDetail(): void {
  if (metricDetailDialog.value?.open) metricDetailDialog.value.close()
}

function handleSaveGoal(goal: MetricGoal): void {
  saveMetricGoal(goal)
  metricGoals.value = loadMetricGoals()
}

function handleRemoveGoal(period: GoalPeriod): void {
  if (!selectedMetric.value) return
  removeMetricGoal(selectedMetric.value.id, period)
  metricGoals.value = loadMetricGoals()
}

function toggleTheme(): void {
  themeMode.value = themeOrder[(themeOrder.indexOf(themeMode.value)+1)%themeOrder.length]!
}

function cycleScaleMode(): void {
  const order: ScaleMode[] = ['fit', 'fill', 'scroll']
  const nextIdx = (order.indexOf(scaleMode.value) + 1) % order.length
  scaleMode.value = order[nextIdx] ?? 'fit'
}

function handleApplyCustomDataset(custom: DashboardDataset): void {
  selectedTrendPoint.value = null
  focusedBusinessEventId.value = ''
  focusedTrendMetricId.value = ''
  selectedBusinessEventId.value = ''
  dataset.value = withDerivedMetrics(restoreTrendGoal(restoreBusinessEvents(JSON.parse(JSON.stringify(custom)) as DashboardDataset)), derivedMetricDefinitions.value)
  activeScenario.value = scenarioIdFor(dataset.value)
}

function closeCsvScorecards(): void {
  csvScorecardsOpen.value = false
  if (window.location.hash.startsWith('#dashboard-view=')) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
  }
}

function updateMetricRule(rule: MetricThresholdRule): void {
  const rules = [...metricRules.value]
  const index = rules.findIndex(item => item.metricId === rule.metricId)
  if (index >= 0) rules[index] = rule
  else rules.push(rule)
  dataset.value = { ...dataset.value, metricThresholds: rules }
}

function deleteMetricRule(metricId: string): void {
  dataset.value = {
    ...dataset.value,
    metricThresholds: metricRules.value.filter(rule => rule.metricId !== metricId)
  }
}

function addAnnotation(annotation: Omit<MetricAnnotation, 'id'>): void {
  const next: MetricAnnotation = { id: crypto.randomUUID(), ...annotation }
  dataset.value = { ...dataset.value, annotations: [...annotationList.value, next].sort((a, b) => a.timestamp.localeCompare(b.timestamp)) }
}

function handleExportAnnotations(): void {
  const filename = `metricdeck-${dataset.value.id.replace(/[^a-z0-9_-]/gi, '-')}-annotations.csv`
  triggerFileDownload(filename, exportAnnotationsCsv(annotationList.value), 'text/csv;charset=utf-8')
}

function simulateTelemetryTick(): void {
  const now = new Date()
  const hh = String(now.getUTCHours()).padStart(2, '0')
  const mm = String(now.getUTCMinutes()).padStart(2, '0')
  const ss = String(now.getUTCSeconds()).padStart(2, '0')
  liveClock.value = `${hh}:${mm}:${ss} UTC`

  const next = withoutDerivedMetrics(JSON.parse(JSON.stringify(dataset.value)) as DashboardDataset)
  next.updatedAt = `${now.toISOString().slice(0, 19).replace('T', ' ')} UTC`

  next.kpis = next.kpis.map((kpi) => {
    if (kpi.value === null) return kpi
    const jitter = (Math.random() - 0.46) * (kpi.value * 0.015)
    const decimals = kpi.decimals ?? 0
    const updatedVal = Number(Math.max(0, kpi.value + jitter).toFixed(decimals))
    const nextSpark = [...kpi.sparkline.slice(1), updatedVal]
    return {
      ...kpi,
      value: updatedVal,
      sparkline: nextSpark
    }
  })

  next.spatialCells = next.spatialCells.map((cell) => {
    const delta = (Math.random() - 0.48) * 2.4
    const util = Number(Math.min(99.5, Math.max(18, cell.utilization + delta)).toFixed(1))
    return {
      ...cell,
      utilization: util
    }
  })

  if (next.trend.points.length >= 2) {
    const last = next.trend.points[next.trend.points.length - 1]!
    const pJitter = (Math.random() - 0.45) * (last.primary * 0.04)
    const sJitter = (Math.random() - 0.45) * Math.max(2, last.secondary * 0.06)
    const nextPoint = {
      timestamp: `${hh}:${mm}`,
      primary: Number(Math.max(1, last.primary + pJitter).toFixed(1)),
      secondary: Math.max(1, Math.round(last.secondary + sJitter))
    }
    next.trend.points = [...next.trend.points.slice(1), nextPoint]
  }

  dataset.value = withDerivedMetrics(next, derivedMetricDefinitions.value)
}

let stopTelemetry: (() => void) | undefined
watch([liveStreamEnabled, streamSource], ([running, source]) => {
  stopTelemetry?.()
  stopTelemetry = undefined
  if (!running) { streamStatus.value = 'stopped'; return }
  if (!source.url) {
    streamStatus.value = 'fallback'
    const timer = setInterval(simulateTelemetryTick, 2200)
    stopTelemetry = () => clearInterval(timer)
    return
  }
  const session = startTelemetry({
    protocol: source.protocol, url: streamUrl(source.protocol, source.url),
    decode(value) {
      if (!value || typeof value !== 'object' || Array.isArray(value) ||
          !Object.keys(value).some(key => Object.hasOwn(dataset.value, key))) return
      const result = validateDashboardJson({ ...dataset.value, ...value, id: dataset.value.id })
      return result.data
    },
    fallback: () => { simulateTelemetryTick(); return dataset.value },
    sample: value => {
      dataset.value = withDerivedMetrics(value, derivedMetricDefinitions.value)
      liveClock.value = new Date().toISOString().slice(11, 19) + ' UTC'
    },
    status: value => streamStatus.value = value
  })
  stopTelemetry = session.stop
})

function snapshotName(ext: string) {
  return 'metricdeck-' + (dataset.value.id.replace(/[^a-z0-9_-]/gi, '-').slice(0,60) || 'dashboard') + '-snapshot.' + ext
}
function handleExportSvg() {
  if(cockpitDomRef.value) triggerFileDownload(snapshotName('svg'), captureStageSvg(cockpitDomRef.value), 'image/svg+xml')
}
function handleExportHtml() {
  if(cockpitDomRef.value) triggerFileDownload(snapshotName('html'), buildHtmlSnapshotDocument(
    captureStageSvg(cockpitDomRef.value, true), dataset.value, themeMode.value, metricGoals.value), 'text/html')
}
async function handleExportPng() {
  if(!cockpitDomRef.value) return
  exportMessage.value = '正在生成 PNG…'
  try {
    await exportStagePng(captureStageSvg(cockpitDomRef.value), snapshotName('png'))
    exportMessage.value = 'PNG 已就绪'
  } catch {
    exportMessage.value = '无法生成 PNG 快照。'
  }
}
function keyboard(event: KeyboardEvent) {
  if (event.ctrlKey || event.altKey || event.metaKey || (event.target as HTMLElement | null)?.closest?.('input,textarea,select,[contenteditable]')) return
  if (cardPresentationMode.value || presentationMode.value) {
    if (event.key === 'Escape' && !help.value?.open) {
      event.preventDefault()
      if (cardPresentationMode.value) void exitCardPresentation()
      else void exitPresentation()
    }
    return
  }
  if (event.key === '?' && !businessEventDialog.value?.open && !metricDetailDialog.value?.open) { event.preventDefault(); if (!help.value?.open) help.value?.showModal() }
  if (event.key.toLowerCase() === 'e' && !help.value?.open && !drawerOpen.value && !businessEventDialog.value?.open && !metricDetailDialog.value?.open) editMode.value = !editMode.value
  if (event.key === 'Escape' && !help.value?.open) drawerOpen.value = false
}
onBeforeMount(restoreDashboardViewFromUrl)
onMounted(() => {
  window.addEventListener('keydown', keyboard)
  window.addEventListener('hashchange', syncDashboardShareRoute)
  window.addEventListener('popstate', syncDashboardShareRoute)
  if (dashboardShareRoute.value) void syncDashboardShareRoute()
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', keyboard)
  window.removeEventListener('hashchange', syncDashboardShareRoute)
  window.removeEventListener('popstate', syncDashboardShareRoute)
  stopTelemetry?.()
  for (const key of Object.keys(paletteTokens)) document.documentElement.style.removeProperty(key)
})
</script>

<style scoped>
.metricdeck-root {
  width: 100%;
  height: 100%;
}

.cockpit-canvas {
  width: 1920px;
  height: 1080px;
  padding: 20px 26px 24px;
  display: grid;
  grid-template-rows: 68px 132px 88px auto minmax(0, 1fr);
  gap: 16px;
}

.trend-chart-drilldown-layout {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.trend-chart-drilldown-layout :deep(.trend-panel) {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

.trend-drilldown-panel {
  flex: 0 0 auto;
  max-height: 150px;
  overflow-y: auto;
  padding: 8px 12px;
  border: 1px solid var(--border-panel);
  border-radius: 8px;
  background: var(--bg-panel);
  color: var(--text-primary);
}

.trend-drilldown-panel > header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.trend-drilldown-panel h3 {
  margin: 0;
  font-size: 12px;
}

.trend-drilldown-panel p {
  margin: 3px 0 0;
  color: var(--text-muted);
  font-size: 10px;
}

.trend-drilldown-panel button {
  flex: none;
  padding: 4px 8px;
  border: 1px solid var(--border-panel);
  border-radius: 6px;
  background: var(--bg-panel-elevated);
  color: var(--text-primary);
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}

.trend-drilldown-records {
  display: grid;
  gap: 4px;
  margin-top: 8px;
}

.trend-drilldown-records article {
  display: grid;
  grid-template-columns: 90px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 8px;
  padding: 5px 7px;
  border-radius: 5px;
  background: var(--bg-subtle);
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.trend-drilldown-records article span:first-child,
.trend-drilldown-records article span:last-child {
  color: var(--text-muted);
}

.trend-drilldown-records article strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cockpit-canvas.has-metric-goals {
  grid-template-rows: 68px 184px 88px auto minmax(0, 1fr);
}

.cockpit-canvas.has-period-comparison {
  grid-template-rows: 68px 132px 88px;
  grid-auto-rows: max-content;
  overflow-y: auto;
}

.cockpit-canvas.has-period-comparison.has-metric-goals {
  grid-template-rows: 68px 184px 88px;
}

.cockpit-canvas.has-period-comparison :deep(.layout-editor) {
  min-height: 480px;
}

.cockpit-canvas.is-card-presentation {
  grid-template-rows: 68px 132px minmax(0, 1fr);
}

.cockpit-canvas.is-card-presentation.has-metric-goals {
  grid-template-rows: 68px 184px minmax(0, 1fr);
}

.cockpit-canvas.is-card-presentation .derived-metrics-container,
.cockpit-canvas.is-card-presentation .derived-metrics-grid,
.cockpit-canvas.is-card-presentation :deep(.layout-editor),
.cockpit-canvas.is-card-presentation :deep(.dashboard-grid) {
  display: contents;
}

.cockpit-canvas.is-card-presentation .derived-metrics-toolbar {
  display: none;
}

.cockpit-canvas.is-card-presentation [data-present-card-active] {
  grid-column: 1 / -1 !important;
  grid-row: 3 / -1 !important;
}

.cockpit-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  border-radius: 14px;
  background: var(--bg-panel);
  border: 1px solid var(--border-panel);
  box-shadow: var(--shadow-panel);
}

.presentation-scope {
  margin: 0;
  color: var(--text-secondary);
  font-size: 12px;
  white-space: nowrap;
}

.presentation-scope span {
  margin-right: 8px;
  color: var(--text-muted);
}

.presentation-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.presentation-position {
  min-width: 48px;
  color: var(--text-secondary);
  font: 700 12px ui-monospace, monospace;
  text-align: center;
}

.brand-cluster {
  display: flex;
  align-items: center;
  gap: 14px;
}

.brand-badge {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--accent-primary), var(--accent-secondary));
  color: #04111f;
  font-weight: 900;
  font-size: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: -0.03em;
}

.org-tag {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--accent-primary);
}

.deck-main-title {
  margin: 1px 0 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.topbar-center-pills {
  display: flex;
  gap: 6px;
  padding: 4px;
  border-radius: 10px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-panel);
}

.scenario-tab {
  padding: 7px 14px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.16s ease;
}

.scenario-tab.is-active {
  background: var(--accent-primary);
  color: #04111f;
}

.topbar-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.view-link-control {
  position: relative;
}

.dashboard-csv-sort-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary);
  font-size: 12px;
}

.dashboard-csv-sort-control select {
  max-width: 112px;
}

.view-link-status:not(:empty) {
  position: absolute;
  z-index: 20;
  top: calc(100% + 8px);
  right: 0;
  width: max-content;
  max-width: 280px;
  padding: 8px 12px;
  border: 1px solid var(--border-panel);
  border-radius: 8px;
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-size: 12px;
}

.dashboard-csv-export-empty {
  position: absolute;
  z-index: 20;
  top: calc(100% + 8px);
  right: 0;
  width: max-content;
  max-width: 280px;
  padding: 8px 12px;
  border: 1px solid var(--border-panel);
  border-radius: 8px;
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-size: 12px;
}

.dashboard-csv-export-status {
  position: absolute;
  z-index: 20;
  top: calc(100% + 8px);
  right: 0;
  width: max-content;
  max-width: 280px;
  padding: 8px 12px;
  border: 1px solid var(--border-panel);
  border-radius: 8px;
  background: var(--bg-panel);
  color: var(--text-secondary);
  font-size: 12px;
}

.status-readout {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-panel);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: var(--text-secondary);
}

.live-indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-muted);
}

.live-indicator.is-live {
  background: var(--accent-success);
  box-shadow: 0 0 10px var(--accent-success);
}

.ctrl-btn {
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-panel);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.ctrl-btn:hover {
  border-color: var(--accent-primary);
}

.studio-trigger {
  background: linear-gradient(135deg, rgba(34, 211, 238, 0.2), rgba(129, 140, 248, 0.2));
  border-color: var(--border-strong);
  color: var(--accent-primary);
}

.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.metric-detail-dialog {
  width: min(980px, calc(100vw - 32px));
  max-height: min(92vh, 900px);
  overflow: auto;
  padding: 18px;
  box-shadow: var(--shadow-panel);
}
.metric-period-comparison { margin-bottom:12px; padding:12px 14px; border:1px solid var(--border-panel); border-radius:10px; background:var(--bg-subtle); }
.metric-period-comparison header h3 { margin:0; font-size:12px; }
.metric-period-comparison header p { margin:4px 0 10px; color:var(--text-muted); font-size:10px; }
.metric-period-date-ranges { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.metric-period-date-group { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:6px 10px; padding:9px; border:1px solid var(--border-panel); border-radius:8px; }
.metric-period-date-group h4 { grid-column:1/-1; margin:0; color:var(--text-primary); font-size:10px; }
.metric-period-date-group label { display:grid; gap:3px; color:var(--text-secondary); font-size:9px; }
.metric-period-date-group input { width:100%; min-width:0; padding:5px; border:1px solid var(--border-panel); border-radius:5px; background:var(--bg-panel); color:var(--text-primary); font:inherit; }
.metric-period-date-group > p { grid-column:1/-1; margin:0; color:var(--text-muted); font-size:9px; font-variant-numeric:tabular-nums; }
.metric-period-results { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; margin-top:9px; }
.metric-period-results article { min-width:0; padding:8px; border-radius:7px; background:var(--bg-panel); }
.metric-period-results h4 { margin:0; color:var(--text-secondary); font-size:9px; }
.metric-period-results p { margin:4px 0 2px; overflow-wrap:anywhere; color:var(--text-primary); font-size:15px; font-weight:800; font-variant-numeric:tabular-nums; }
.metric-period-results small { color:var(--text-muted); font-size:8px; font-variant-numeric:tabular-nums; }
.metric-period-coverage { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin-top:8px; }
.metric-period-coverage article { min-width:0; padding:8px; border:1px solid var(--border-panel); border-radius:7px; background:var(--bg-panel); }
.metric-period-coverage h4 { margin:0; color:var(--text-secondary); font-size:9px; }
.metric-period-coverage p { margin:4px 0 2px; color:var(--text-primary); font-size:10px; font-weight:700; font-variant-numeric:tabular-nums; }
.metric-period-coverage small,.metric-period-coverage-note { color:var(--text-muted); font-size:9px; }
.metric-period-coverage-note { grid-column:1/-1; margin:0; }
.metric-period-status,.metric-period-note { margin:8px 0 0; color:var(--text-secondary); font-size:10px; }
.metric-period-note { color:var(--text-muted); }
.business-event-dialog {
  width: min(920px, calc(100vw - 32px));
  max-height: min(92vh, 900px);
  overflow: auto;
  padding: 18px;
  box-shadow: var(--shadow-panel);
}
.local-snapshot-dialog {
  width: min(980px, calc(100vw - 32px));
  max-height: min(92vh, 900px);
  overflow: auto;
  padding: 18px;
  box-shadow: var(--shadow-panel);
}
.local-snapshot-panel { display:grid; gap:12px; }
.local-snapshot-message { margin:0; color:var(--accent-primary); font-size:11px; }
.local-snapshot-details { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.local-snapshot-details > div { display:grid; gap:4px; min-width:0; padding:10px 12px; border:1px solid var(--border-panel); border-radius:9px; background:var(--bg-subtle); }
.local-snapshot-details span,.local-snapshot-details small { color:var(--text-muted); font-size:10px; }
.local-snapshot-details strong { overflow-wrap:anywhere; font-size:11px; }
.local-snapshot-table-wrap { overflow:auto; border:1px solid var(--border-panel); border-radius:9px; }
.local-snapshot-table { width:100%; min-width:720px; border-collapse:collapse; font-size:11px; font-variant-numeric:tabular-nums; }
.local-snapshot-table th,.local-snapshot-table td { padding:9px 10px; border-bottom:1px solid var(--grid-line); text-align:left; white-space:nowrap; }
.local-snapshot-table thead th { color:var(--text-secondary); background:var(--bg-subtle); font-size:10px; }
.local-snapshot-table tbody th { color:var(--text-primary); font-weight:700; }
.local-snapshot-table tbody tr:last-child th,.local-snapshot-table tbody tr:last-child td { border-bottom:0; }
.local-snapshot-no-metrics { color:var(--text-muted); text-align:center !important; }
.local-snapshot-status-pill { display:inline-block; padding:3px 7px; border:1px solid var(--border-panel); border-radius:999px; color:var(--text-secondary); font-size:9px; font-weight:750; }
.local-snapshot-status-pill.is-increased { border-color:color-mix(in srgb,var(--accent-success),transparent 55%); color:var(--accent-success); }
.local-snapshot-status-pill.is-decreased { border-color:color-mix(in srgb,var(--accent-warning),transparent 55%); color:var(--accent-warning); }
.local-snapshot-status-pill.is-new { border-color:color-mix(in srgb,var(--accent-primary),transparent 55%); color:var(--accent-primary); }
.local-snapshot-empty { margin:0; padding:14px; border:1px solid var(--border-panel); border-radius:9px; background:var(--bg-subtle); color:var(--text-secondary); font-size:12px; line-height:1.6; }
.local-snapshot-actions { display:flex; justify-content:flex-end; gap:8px; }
.metric-detail-header { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:12px; }
.metric-detail-header h2 { margin:2px 0 0; font-size:18px; }
.metric-detail-header button { border:0; background:transparent; color:var(--text-muted); font-size:24px; cursor:pointer; }
.detail-eyebrow { margin:0; color:var(--text-muted); font:700 9px ui-monospace,monospace; letter-spacing:.1em; }
.metric-detail-summary { display:grid; grid-template-columns:minmax(150px,.45fr) minmax(0,1fr); gap:12px; margin-bottom:12px; padding:12px 14px; border:1px solid var(--border-panel); border-radius:10px; background:var(--bg-subtle); }
.metric-detail-summary > div { display:grid; gap:4px; }
.metric-detail-summary span,.metric-detail-summary small { color:var(--text-muted); font-size:10px; }
.metric-detail-summary strong { font-size:18px; font-variant-numeric:tabular-nums; }
.metric-detail-summary p { align-self:center; margin:0; color:var(--text-secondary); font-size:11px; line-height:1.6; }
.metric-observations { margin-bottom:12px; padding:12px 14px; border:1px solid var(--border-panel); border-radius:10px; background:var(--bg-subtle); }
.metric-observations-header { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; }
.metric-observations-header button { padding:6px 9px; border:1px solid var(--border-panel); border-radius:6px; background:var(--bg-panel); color:var(--text-primary); font:inherit; font-size:11px; cursor:pointer; }
.metric-observations-header button:hover:enabled { border-color:var(--accent-primary); }
.metric-observations-header button:disabled { opacity:.5; cursor:default; }
.metric-observations h3 { margin:0; font-size:12px; }
.metric-observations p { margin:4px 0 8px; color:var(--text-muted); font-size:10px; }
.metric-observations table { width:100%; border-collapse:collapse; font-size:10px; font-variant-numeric:tabular-nums; }
.metric-observations th,.metric-observations td { padding:4px 6px; border-top:1px solid var(--grid-line); text-align:left; }
.business-event-hint { margin:8px 0; padding:9px 11px; border-left:3px solid var(--accent-primary); border-radius:4px; background:var(--bg-subtle); color:var(--text-secondary); font-size:12px; }
.business-event-location { display:flex; justify-content:space-between; align-items:center; gap:12px; margin:10px 0; padding:9px 11px; border:1px solid var(--border-panel); border-radius:8px; background:var(--bg-subtle); color:var(--text-secondary); font-size:12px; }
.business-event-location button { flex:none; padding:6px 9px; border:1px solid var(--border-panel); border-radius:6px; background:var(--bg-panel); color:var(--text-primary); font:inherit; cursor:pointer; }
.business-event-location button:hover { border-color:var(--accent-primary); }

.derived-metrics-container { display:grid; gap:12px; min-height:142px; }
.derived-metrics-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr)); gap:12px; }
.derived-metrics-toolbar { grid-column:1/-1; display:flex; align-items:center; flex-wrap:wrap; gap:8px 12px; padding:8px 12px; border:1px solid var(--border-panel); border-radius:10px; background:var(--bg-panel); color:var(--text-secondary); font-size:11px; }
.derived-metrics-toolbar > span { color:var(--text-primary); font-weight:700; }
.derived-metrics-toolbar label { display:flex; align-items:center; gap:6px; }
.derived-metrics-toolbar input { width:128px; padding:5px 6px; border:1px solid var(--border-panel); border-radius:6px; background:var(--bg-subtle); color:var(--text-primary); font:inherit; }
.derived-metrics-toolbar button { padding:5px 8px; border:1px solid var(--border-panel); border-radius:6px; background:var(--bg-subtle); color:var(--text-primary); font:inherit; cursor:pointer; }
.derived-metrics-toolbar button:disabled { opacity:.5; cursor:default; }
.derived-metrics-toolbar small { flex:1 1 260px; color:var(--text-muted); font-size:10px; }
.derived-metric-card { display:grid; grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr); align-items:center; gap:20px; min-width:0; padding:12px 16px; overflow:hidden; }
.derived-metric-summary { min-width:0; }
.derived-metric-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; }
.derived-metric-eyebrow { margin:0; color:var(--accent-primary); font:700 9px ui-monospace,monospace; letter-spacing:.1em; }
.derived-metric-heading h2 { margin:3px 0 0; overflow:hidden; font-size:13px; text-overflow:ellipsis; white-space:nowrap; }
.derived-metric-change { flex:none; color:var(--accent-success); font:700 11px ui-monospace,monospace; }
.derived-metric-change.is-negative { color:var(--accent-warning); }
.derived-metric-change.is-neutral { color:var(--text-muted); }
.derived-metric-value { margin:8px 0 2px; font-size:24px; font-weight:800; font-variant-numeric:tabular-nums; letter-spacing:-.04em; }
.derived-metric-value span { color:var(--text-secondary); font-size:12px; letter-spacing:0; }
.derived-metric-formula,.derived-metric-ratio { margin:3px 0 0; overflow:hidden; color:var(--text-muted); font:10px ui-monospace,monospace; text-overflow:ellipsis; white-space:nowrap; }
.derived-metric-chart { display:grid; gap:6px; min-width:0; }
.derived-metric-chart > span { color:var(--text-secondary); font-size:10px; font-weight:700; }
.derived-metric-chart svg { width:100%; height:82px; overflow:visible; }
.derived-metric-chart line { stroke:var(--grid-line); stroke-width:1; }
.derived-metric-chart polyline { fill:none; stroke:var(--accent-primary); stroke-width:2.5; stroke-linecap:round; stroke-linejoin:round; }
.derived-metric-chart circle { fill:var(--accent-primary); stroke:var(--bg-panel); stroke-width:1.5; }
.derived-metric-chart text { fill:var(--text-secondary); font:9px ui-monospace,monospace; }

dialog {
  background: var(--bg-panel-elevated);
  color: var(--text-primary);
  border: 1px solid var(--border-strong);
  border-radius: 14px;
  padding: 24px;
}
.dashboard-snapshot-dialog,
.dashboard-snapshot-history-dialog {
  width: min(1080px, calc(100vw - 32px));
  max-height: min(92vh, 900px);
  overflow: auto;
  box-shadow: var(--shadow-panel);
}
.dashboard-snapshot-history-dialog {
  padding: 0;
}
dialog::backdrop { background: var(--drawer-backdrop); }

@media (max-width: 680px) {
  .business-event-dialog { padding:14px; }
  .local-snapshot-dialog { padding:14px; }
  .metric-detail-summary { grid-template-columns:1fr; }
  .business-event-location { align-items:flex-start; flex-direction:column; }
  .local-snapshot-details { grid-template-columns:1fr; }
}
</style>
