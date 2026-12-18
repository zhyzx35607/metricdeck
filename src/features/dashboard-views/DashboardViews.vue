<template>
  <section
    ref="dashboardRoot"
    class="dashboard-views"
    :class="{ 'is-readonly': readOnly, 'is-display-mode': isDisplayMode }"
    :data-testid="readOnly ? 'shared-dashboard-view' : 'dashboard-views'"
    :aria-label="readOnly ? '共享仪表盘视图' : '仪表盘视图'"
  >
    <header class="views-heading">
      <div>
        <p class="eyebrow">MetricDeck · 仪表盘视图</p>
        <h2>{{ currentView?.name ?? '仪表盘画布' }}</h2>
        <p v-if="sourceName" class="source-name">{{ sourceName }}</p>
      </div>
      <div v-if="!isDisplayMode" class="view-actions">
        <button
          v-if="currentView && !readOnly && !isDisplayMode"
          type="button"
          class="secondary-button"
          data-testid="dashboard-display-enter"
          @click="enterDisplayMode"
        >
          进入大屏展示
        </button>
        <button
          v-if="currentView && !readOnly && !isDisplayMode"
          type="button"
          class="secondary-button"
          data-testid="dashboard-view-share"
          :disabled="!metrics.length"
          @click="emit('share')"
        >
          创建分享链接
        </button>
        <button
          v-if="currentView && !isDisplayMode"
          type="button"
          class="secondary-button"
          data-testid="dashboard-view-html-export"
          :disabled="!metrics.length"
          @click="emit('export')"
        >
          导出 HTML
        </button>
      </div>
      <button
        v-if="isDisplayMode"
        type="button"
        class="secondary-button"
        data-testid="dashboard-display-exit"
        @click="exitDisplayMode"
      >
        退出大屏展示（Esc）
      </button>
      <nav v-if="isDisplayMode && views.length > 1" class="presentation-navigation" aria-label="演示导航">
        <button
          type="button"
          class="secondary-button"
          data-testid="dashboard-display-previous"
          aria-label="上一个仪表盘"
          @click="goPrevious"
        >上一个</button>
        <button
          type="button"
          class="secondary-button"
          data-testid="dashboard-display-next"
          aria-label="下一个仪表盘"
          @click="goNext"
        >下一个</button>
      </nav>
    </header>

    <div v-if="!readOnly && !isDisplayMode" class="view-manager">
      <form class="save-view-form" @submit.prevent="saveView">
        <label for="dashboard-view-name">保存当前筛选条件和布局</label>
        <div class="save-row">
          <input
            id="dashboard-view-name"
            v-model="newViewName"
            data-testid="dashboard-view-name"
            type="text"
            maxlength="80"
            placeholder="例如：每周经营复盘"
          />
          <button
            type="submit"
            class="primary-button"
            data-testid="dashboard-view-save"
            :disabled="!metrics.length || (!filters.selectedMeasures.length && !filters.derivedMeasures?.length)"
          >
            保存视图
          </button>
        </div>
      </form>

      <div v-if="views.length" class="saved-views" aria-label="已保存的仪表盘视图">
        <div class="saved-views-title">已保存的视图</div>
        <div class="saved-view-list">
          <article v-for="view in views" :key="view.id" class="saved-view" :class="{ active: view.id === activeViewId }" :data-testid="`dashboard-view-item-${view.id}`">
            <button type="button" class="saved-view-select" :aria-pressed="view.id === activeViewId" @click="emit('select', view.id)">
              <span>{{ view.name }}</span>
              <small>{{ selectedMeasures(view.filters).length }} 项指标 · {{ view.filters.period }} 天</small>
            </button>
            <div class="saved-view-tools">
              <button type="button" :aria-label="`重命名 ${view.name}`" @click="beginRename(view.id, view.name)">重命名</button>
              <button type="button" :aria-label="`复制 ${view.name}`" @click="emit('duplicate', view.id)">复制</button>
              <button type="button" :aria-label="`删除 ${view.name}`" @click="emit('delete', view.id)">删除</button>
            </div>
            <form v-if="renameId === view.id" class="rename-form" @submit.prevent="finishRename(view.id)">
              <input v-model="renameName" type="text" maxlength="80" :aria-label="`${view.name} 的新名称`" />
              <button type="submit" :disabled="!renameName.trim()">保存名称</button>
              <button type="button" @click="renameId = null">取消</button>
            </form>
          </article>
        </div>
      </div>
    </div>

    <section v-if="!readOnly && !isDisplayMode" class="filter-presets-panel" aria-label="仪表盘筛选预设">
      <div class="filter-presets-heading">
        <div>
          <span class="summary-label">快速切换</span>
          <h3>筛选预设</h3>
        </div>
        <p>当前视图：<strong data-testid="dashboard-filter-preset-active">{{ activeFilterPresetName || '未命名筛选' }}</strong></p>
      </div>
      <form class="filter-preset-save-form" @submit.prevent="saveFilterPreset">
        <label for="dashboard-filter-preset-name">保存当前日期、业务线和指标筛选</label>
        <div class="filter-preset-save-row">
          <input
            id="dashboard-filter-preset-name"
            v-model="newFilterPresetName"
            data-testid="dashboard-filter-preset-name"
            type="text"
            maxlength="80"
            placeholder="例如：华东季度复盘"
          />
          <button
            type="submit"
            class="primary-button"
            data-testid="dashboard-filter-preset-save"
            :disabled="!newFilterPresetName.trim()"
          >保存筛选预设</button>
        </div>
      </form>
      <div v-if="filterPresets.length" class="filter-preset-list" data-testid="dashboard-filter-presets">
        <article
          v-for="preset in filterPresets"
          :key="preset.id"
          class="dashboard-filter-preset"
          :class="{ active: preset.id === activeFilterPresetId }"
        >
          <button
            type="button"
            class="filter-preset-select"
            :aria-label="`应用筛选预设：${preset.name}`"
            :aria-pressed="preset.id === activeFilterPresetId"
            @click="emit('select-filter-preset', preset.id)"
          >
            <span>{{ preset.name }}</span>
            <small>{{ preset.filters.dimensionValue || '全部业务线' }} · 最近 {{ preset.filters.period }} 天 · {{ selectedMeasures(preset.filters).length }} 项指标</small>
          </button>
          <div class="filter-preset-tools">
            <button type="button" :aria-label="`重命名筛选预设：${preset.name}`" @click="beginFilterPresetRename(preset.id, preset.name)">重命名</button>
            <button type="button" :aria-label="`删除筛选预设：${preset.name}`" @click="emit('delete-filter-preset', preset.id)">删除</button>
          </div>
          <form
            v-if="filterPresetRenameId === preset.id"
            class="filter-preset-rename-form"
            @submit.prevent="finishFilterPresetRename(preset.id)"
          >
            <input v-model="filterPresetRenameName" data-testid="dashboard-filter-preset-rename" type="text" maxlength="80" :aria-label="`${preset.name} 的新名称`" />
            <button type="submit" data-testid="dashboard-filter-preset-rename-save" :disabled="!filterPresetRenameName.trim()">保存名称</button>
            <button type="button" @click="filterPresetRenameId = null">取消</button>
          </form>
        </article>
      </div>
      <p v-else class="filter-preset-empty">保存常用组合后，可一键切换仪表盘关联图表的查看范围。</p>
    </section>

    <div v-if="currentView" class="view-summary">
      <div>
        <span class="summary-label">已保存的筛选条件</span>
        <strong data-testid="dashboard-filter-summary">{{ filterSummary }}</strong>
      </div>
      <div>
        <span class="summary-label">指标</span>
        <strong>{{ selectedMeasures(currentView.filters).map(metricLabel).join('、') || '未选择指标' }}</strong>
      </div>
    </div>

    <div v-if="shareUrl && !isDisplayMode" class="share-url-row">
      <label for="dashboard-view-share-url">只读分享链接</label>
      <input id="dashboard-view-share-url" data-testid="dashboard-view-share-url" :value="shareUrl" readonly />
      <button type="button" class="secondary-button" @click="copyShareUrl">复制链接</button>
    </div>

    <BusinessEventEditor
      v-if="!isDisplayMode && !readOnly && metrics.length"
      :model-value="displayedBusinessEvents"
      :metrics="eventMetricOptions"
      :default-date="latestChartDate"
      @update:model-value="emit('business-events-change', $event)"
      @locate="locateEvent"
    />
    <section v-else-if="!isDisplayMode && displayedBusinessEvents.events.length" class="readonly-events" aria-label="业务事件">
      <label><input v-model="readonlyEventsHidden" type="checkbox" /> 隐藏全部事件</label>
      <button
        v-for="event in displayedBusinessEvents.events"
        :key="event.id"
        type="button"
        class="secondary-button"
        @click="locateEvent(event)"
      >{{ event.title }} · {{ event.startDate }}<template v-if="event.endDate !== event.startDate"> 至 {{ event.endDate }}</template></button>
    </section>
    <div v-if="locatedEvent && !isDisplayMode" class="event-location" role="status">
      <span>已定位 {{ locatedEvent.title }} · {{ locatedEvent.startDate }}<template v-if="locatedEvent.endDate !== locatedEvent.startDate"> 至 {{ locatedEvent.endDate }}</template></span>
      <button type="button" class="secondary-button" @click="clearEventLocation">显示完整趋势</button>
    </div>

    <div v-if="!metrics.length" class="canvas-empty" role="status">
      至少选择一个数值指标，才能在此画布中查看指标卡。
    </div>
    <div v-else class="dashboard-canvas" :aria-label="`${currentView?.name ?? '仪表盘'}指标卡`">
      <article
        v-for="(card, index) in visibleCards"
        :key="cardKey(card)"
        class="canvas-card"
        :class="card.kind === 'chart' ? 'chart-card' : card.kind === 'kpi' ? 'kpi-card' : 'segment-change-card'"
        :data-testid="`view-card-${card.kind}-${card.id}`"
        :data-chart-points="card.kind === 'chart' ? JSON.stringify(chartTrend(card.id)) : undefined"
        :data-drag-card="cardKey(card)"
        :draggable="!readOnly && !isDisplayMode"
        @dragstart="startDrag($event, cardKey(card))"
        @dragover.prevent
        @drop="dropCard($event, index)"
        @dragend="draggedCard = null"
      >
        <template v-if="card.kind === 'kpi'">
          <div class="card-heading">
            <h3>{{ metricFor(card.id)?.column }}</h3>
            <span>{{ metricFor(card.id)?.format ? '派生指标' : aggregationLabel }}</span>
          </div>
          <p class="metric-value">{{ metricFor(card.id)?.currentValueMissing ? '—' : formatMetricValue(metricFor(card.id), metricFor(card.id)?.summary.currentValue ?? 0) }}</p>
          <p class="metric-change" :class="changeClass(metricFor(card.id)?.summary.changePercent ?? null)">
            {{ formatChange(metricFor(card.id)?.summary.changePercent ?? null) }}
          </p>
          <div class="metric-comparison">
            <span>{{ metricFor(card.id)?.summary.previousLabel }}</span>
            <strong>{{ previousValue(card.id) }}</strong>
          </div>
          <div v-if="targetFor(card.id)" class="metric-target-progress" :class="`target-${targetProgress(card.id)!.status}`" :data-testid="`dashboard-target-status-${card.id}`" role="status">
            <strong>{{ targetFor(card.id)!.name }} · {{ targetProgress(card.id)!.label }}</strong>
            <span>{{ targetProgress(card.id)!.current === null ? '最新有效值：暂无数据' : `最新有效值 ${formatMetricValue(metricFor(card.id), targetProgress(card.id)!.current!)}` }}</span>
            <span>{{ targetProgress(card.id)!.detail }}</span>
          </div>
        </template>
        <template v-else-if="card.kind === 'chart'">
          <div class="card-heading chart-card-heading">
            <div><span class="chart-eyebrow">趋势 · {{ filters.period }} 天</span><h3>{{ metricFor(card.id)?.column }}</h3></div>
            <div class="chart-actions">
              <span>{{ chartTrend(card.id).length }} 个数据点</span>
              <select v-if="!readOnly && !isDisplayMode" :value="chartType(card.id)" :data-testid="`dashboard-chart-type-${card.id}`" :aria-label="`${metricFor(card.id)?.column ?? card.id}图表类型`" @change="emit('chart-type-change', card.id, ($event.target as HTMLSelectElement).value as MetricChartType)">
                <option value="line">折线图</option><option value="bar">柱状图</option>
              </select>
              <button
                type="button"
                class="secondary-button chart-download"
                data-testid="dashboard-chart-data-toggle"
                :aria-label="`${openDataMetricId === card.id ? '收起' : '查看'} ${metricFor(card.id)?.column ?? card.id} 图表数据`"
                :aria-expanded="openDataMetricId === card.id"
                :aria-controls="`chart-data-${index}`"
                @click="openDataMetricId = openDataMetricId === card.id ? null : card.id"
              >{{ openDataMetricId === card.id ? '收起数据' : '查看数据' }}</button>
              <button
                type="button"
                class="secondary-button chart-download"
                data-testid="dashboard-chart-data-download"
                :aria-label="`下载 ${metricFor(card.id)?.column ?? card.id} 图表 CSV`"
                :disabled="!hasChartData(card.id)"
                @click="downloadChartCsv(card.id)"
              >下载 CSV</button>
              <button
                v-if="hasChartData(card.id)"
                type="button"
                class="secondary-button chart-download"
                data-testid="dashboard-chart-image-download"
                :aria-label="`下载 ${metricFor(card.id)?.column ?? card.id} 图表图片`"
                @click="downloadChart(card.id, $event)"
              >下载图片</button>
            </div>
          </div>
          <MetricTargetEditor v-if="!readOnly && !isDisplayMode" :metric-id="card.id" :target="targetFor(card.id)" @save="emit('target-change', card.id, $event)" />
          <p v-if="chartDownloadError && chartDownloadError.id === card.id" class="chart-download-error" role="alert">{{ chartDownloadError.message }}</p>
          <svg v-if="chartTrend(card.id).length || targetFor(card.id)" viewBox="0 0 640 220" role="img" :aria-label="`${card.id}时间序列${chartType(card.id) === 'bar' ? '柱状图' : '折线图'}`">
            <line class="grid-line" x1="30" y1="32" x2="610" y2="32" />
            <line class="grid-line" x1="30" y1="104" x2="610" y2="104" />
            <line class="grid-line" x1="30" y1="176" x2="610" y2="176" />
            <template v-if="chartType(card.id) === 'line'">
              <path class="chart-series" :d="chartPath(card.id)" />
              <circle
              v-for="(coordinate, pointIndex) in chartCoordinates(card.id).filter(point => point.y !== null)"
              :key="`${coordinate.point.label}-${pointIndex}`"
              class="chart-dot"
              :cx="coordinate.x"
              :cy="coordinate.y!"
              r="4"
              ><title>{{ coordinate.point.label }} · {{ formatMetricValue(metricFor(card.id), coordinate.point.value!) }}</title></circle>
            </template>
            <template v-else>
              <rect v-for="(coordinate, pointIndex) in chartCoordinates(card.id).filter(point => point.y !== null)" :key="pointIndex" class="chart-bar" :x="coordinate.x - chartBarWidth(card.id) / 2" :y="Math.min(coordinate.y!, chartScale(card.id).y(0))" :width="chartBarWidth(card.id)" :height="Math.max(1, Math.abs(chartScale(card.id).y(0) - coordinate.y!))" rx="2"><title>{{ coordinate.point.label }} · {{ formatMetricValue(metricFor(card.id), coordinate.point.value!) }}</title></rect>
            </template>
            <g v-if="targetFor(card.id)" :data-testid="`dashboard-target-line-${card.id}`" class="chart-target">
              <line class="chart-target-line" x1="30" x2="610" :y1="chartScale(card.id).y(targetFor(card.id)!.value)" :y2="chartScale(card.id).y(targetFor(card.id)!.value)" />
              <text class="chart-target-label" x="606" :y="chartScale(card.id).y(targetFor(card.id)!.value) - 7" text-anchor="end">{{ targetFor(card.id)!.name }} · {{ formatMetricValue(metricFor(card.id), targetFor(card.id)!.value) }}</text>
            </g>
            <BusinessEventOverlay
              :events="displayedBusinessEvents.events"
              :hidden="eventsHidden"
              :metric-ids="[card.id, metricFor(card.id)?.column ?? card.id]"
              :points="eventPoints(card.id)"
              :left="30"
              :right="610"
              :top="32"
              :bottom="176"
              @select="selectedEventId = $event.id"
            />
            <text class="axis-label" x="30" y="207">{{ chartTrend(card.id)[0]?.label }}</text>
            <text class="axis-label" x="610" y="207" text-anchor="end">{{ chartTrend(card.id).at(-1)?.label }}</text>
          </svg>
          <p v-if="targetFor(card.id) && !hasChartData(card.id)" class="no-chart-data">暂无有效数据，目标线将保留显示。</p>
          <p v-else-if="!hasChartData(card.id)" class="no-chart-data">此统计期间内没有数据。</p>
          <section v-if="openDataMetricId === card.id && openChartData" :id="`chart-data-${index}`" class="chart-data" data-testid="dashboard-chart-data" :aria-label="`${metricFor(card.id)?.column ?? card.id}图表数据`">
            <p class="chart-data-help">图表聚合数据（非原始明细），与当前图中数据点一致；不包含目标线或移动平均。数值保留原始精度，缺失值留空，不补为 0。</p>
            <p v-if="isScenarioMetric(card.id)" class="chart-data-help">此图为场景派生指标，沿用场景计算结果，不受导入 CSV 的业务筛选影响；无日期时保留周期标签。</p>
            <p v-else-if="filters.period > 45 && !filters.smoothingWindow" class="chart-data-help">当前按月聚合，日期为当月 1 日，表示整月数据而非当天明细。</p>
            <p v-if="metricFor(card.id)?.format === 'percent'" class="chart-data-help">百分比沿用图表刻度，例如数值 25 表示 25%，不再次换算。</p>
            <p v-else-if="metricFor(card.id)?.format === 'currency'" class="chart-data-help">货币数值的单位与图表一致，表格和 CSV 不附加货币符号。</p>
            <p v-if="!hasChartData(card.id)" class="no-chart-data" data-testid="dashboard-chart-data-empty" role="status">当前图表暂无有效数据，请调整筛选或时间范围。</p>
            <div v-if="openChartData.rows.length" class="chart-data-scroll" tabindex="0" :aria-label="`${metricFor(card.id)?.column ?? card.id}数据表，可横向滚动`">
              <table data-testid="dashboard-chart-data-table" :aria-label="`${metricFor(card.id)?.column ?? card.id}图表聚合数据`">
                <thead><tr><th v-for="(header, headerIndex) in openChartData.headers" :key="headerIndex" scope="col">{{ header }}</th></tr></thead>
                <tbody><tr v-for="(row, rowIndex) in openChartData.rows" :key="rowIndex"><td v-for="(cell, cellIndex) in row" :key="cellIndex">{{ cell }}</td></tr></tbody>
              </table>
            </div>
          </section>
        </template>
        <template v-else>
          <div class="card-heading">
            <div><span class="chart-eyebrow">分类贡献 · {{ card.analysis.dimension }}</span><h3>{{ card.analysis.measureColumn }}</h3></div>
            <span>{{ card.analysis.currentPeriod }} 对比 {{ card.analysis.previousPeriod }}</span>
          </div>
          <p class="segment-card-total">{{ formatValue(card.analysis.currentTotal) }} 对比 {{ formatValue(card.analysis.previousTotal) }} <strong :class="changeClass(card.analysis.totalChange)">变化 {{ formatSignedAmount(card.analysis.totalChange) }}</strong></p>
          <svg class="segment-card-chart" :viewBox="`0 0 640 ${segmentChartHeight(card.analysis.segments.length)}`" role="img" :aria-label="`${card.analysis.measureColumn} 按 ${card.analysis.dimension} 分类的贡献`">
            <line class="segment-card-zero" x1="390" y1="8" x2="390" :y2="segmentChartHeight(card.analysis.segments.length) - 8" />
            <g v-for="(segment, segmentIndex) in card.analysis.segments.slice(0, 6)" :key="`${segment.value}-${segmentIndex}`">
              <text class="segment-card-label" x="8" :y="segmentIndex * 30 + 21">{{ segment.value }}</text>
              <rect :x="segmentBarX(segment.change, card.analysis.segments)" :y="segmentIndex * 30 + 7" :width="segmentBarWidth(segment.change, card.analysis.segments)" height="18" rx="4" :class="segment.change >= 0 ? 'segment-card-positive' : 'segment-card-negative'" />
              <text class="segment-card-value" x="628" :y="segmentIndex * 30 + 21" text-anchor="end">{{ formatValue(segment.change) }}</text>
            </g>
          </svg>
          <p v-if="card.analysis.segments.length > 6" class="segment-card-more">仅显示变化幅度最大的 6 个分类。</p>
        </template>
      </article>
    </div>

    <BusinessEventDetails :event="selectedEvent" @close="selectedEventId = null" />

    <section class="annotations-panel" aria-label="视图注释">
      <div class="annotation-heading">
        <div><span class="summary-label">会议记录</span><h3>注释</h3></div>
        <span>{{ displayedAnnotations.length }}</span>
      </div>
      <ul v-if="displayedAnnotations.length" class="annotation-list">
        <li v-for="(annotation, index) in displayedAnnotations" :key="`${index}-${annotation}`">{{ annotation }}</li>
      </ul>
      <p v-else-if="!isDisplayMode" class="annotation-empty">添加团队或汇报会议的背景信息。</p>
      <form v-if="!readOnly && !isDisplayMode" class="annotation-form" @submit.prevent="addAnnotation">
        <input v-model="annotationText" data-testid="view-annotation" type="text" maxlength="300" placeholder="为此视图添加注释" />
        <button type="submit" :disabled="!annotationText.trim()">添加注释</button>
      </form>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { SnapshotMetric } from '../csv-scorecards/snapshot'
import BusinessEventDetails from '../business-event-annotations/BusinessEventDetails.vue'
import BusinessEventEditor from '../business-event-annotations/BusinessEventEditor.vue'
import BusinessEventOverlay from '../chart-annotations/BusinessEventOverlay.vue'
import { normalizeBusinessEventState, type BusinessEvent, type BusinessEventState } from '../business-event-annotations/events'
import type { BusinessEventPoint } from '../chart-annotations/geometry'
import type { DashboardCard, DashboardFilters, DashboardView } from './views'
import { defaultCards } from './views'
import { buildChartDataCsv, buildChartDataTable, type ChartDataTable } from './chart-data'
import { useDashboardDisplayMode } from '../dashboard-display-mode/useDashboardDisplayMode'
import { useDashboardPresentation } from '../dashboard-presentation/useDashboardPresentation'
import type { DashboardFilterPreset } from '../dashboard-filter-presets/presets'
import { downloadChartImage } from '../chart-image-export/exportSvgChart'
import MetricTargetEditor from '../metric-targets/MetricTargetEditor.vue'
import { metricTargetDescription, metricTargetScale, type MetricChartType, type MetricTarget } from '../metric-targets/targets'

const props = withDefaults(defineProps<{
  metrics: SnapshotMetric[]
  filters: DashboardFilters
  dateWindow?: { dateFrom: string; dateTo: string } | null
  views: DashboardView[]
  annotations?: string[]
  businessEvents?: BusinessEventState
  draftCards?: DashboardCard[]
  filterPresets?: DashboardFilterPreset[]
  activeFilterPresetId?: string | null
  activeViewId: string | null
  readOnly?: boolean
  sourceName?: string
  shareUrl?: string
}>(), {
  readOnly: false,
  annotations: () => [],
  sourceName: '',
  shareUrl: '',
  filterPresets: () => [],
  activeFilterPresetId: null
})

const dashboardRoot = ref<HTMLElement | null>(null)
const { isDisplayMode, enter: requestDisplayMode, exit: leaveDisplayMode } = useDashboardDisplayMode()

const emit = defineEmits<{
  save: [name: string]
  rename: [id: string, name: string]
  duplicate: [id: string]
  delete: [id: string]
  select: [id: string]
  layout: [cards: DashboardCard[]]
  annotation: [note: string]
  share: []
  export: []
  'business-events-change': [state: BusinessEventState]
  'event-locate': [event: BusinessEvent]
  'event-clear': []
  'create-filter-preset': [name: string]
  'select-filter-preset': [id: string]
  'rename-filter-preset': [id: string, name: string]
  'delete-filter-preset': [id: string]
  'presentation-change': [active: boolean]
  'target-change': [id: string, target: MetricTarget | null]
  'chart-type-change': [id: string, type: MetricChartType]
}>()

const newViewName = ref('')
const renameId = ref<string | null>(null)
const renameName = ref('')
const newFilterPresetName = ref('')
const filterPresetRenameId = ref<string | null>(null)
const filterPresetRenameName = ref('')
const annotationText = ref('')
const draggedCard = ref<string | null>(null)
const selectedEventId = ref<string | null>(null)
const locatedEventId = ref<string | null>(null)
const chartDownloadError = ref<{ id: string; message: string } | null>(null)
const openDataMetricId = ref<string | null>(null)
const openChartData = computed(() => openDataMetricId.value === null ? null : chartData(openDataMetricId.value))
const readonlyEventsHiddenOverride = ref<boolean | null>(null)
const currentView = computed(() => props.views.find(view => view.id === props.activeViewId) ?? null)
const presentation = useDashboardPresentation(
  computed(() => props.views),
  computed(() => props.activeViewId),
  isDisplayMode,
  id => emit('select', id)
)
const { goPrevious, goNext } = presentation
const activeFilterPresetName = computed(() => props.filterPresets.find(preset => preset.id === props.activeFilterPresetId)?.name ?? '')
const displayedAnnotations = computed(() => currentView.value?.annotations ?? props.annotations)
const displayedBusinessEvents = computed(() => normalizeBusinessEventState(props.businessEvents ?? currentView.value?.businessEvents))
const readonlyEventsHidden = computed({
  get: () => readonlyEventsHiddenOverride.value ?? displayedBusinessEvents.value.hidden,
  set: (hidden: boolean) => { readonlyEventsHiddenOverride.value = hidden }
})
const eventsHidden = computed(() => props.readOnly ? readonlyEventsHidden.value : displayedBusinessEvents.value.hidden)
const selectedEvent = computed(() => displayedBusinessEvents.value.events.find(event => event.id === selectedEventId.value) ?? null)
const locatedEvent = computed(() => displayedBusinessEvents.value.events.find(event => event.id === locatedEventId.value) ?? null)
const eventMetricOptions = computed(() => props.metrics.map(metric => ({ id: metric.id ?? metric.column, label: metric.column })))
const latestChartDate = computed(() => props.metrics.flatMap(metric => metric.chartTrend?.map(point => point.date) ?? []).sort().at(-1))

watch(() => props.activeViewId, () => {
  openDataMetricId.value = null
  selectedEventId.value = null
  locatedEventId.value = null
  readonlyEventsHiddenOverride.value = null
})
watch(isDisplayMode, active => emit('presentation-change', active))
const aggregationLabel = computed(() => {
  const aggregation = currentView.value?.filters.aggregation ?? props.filters.aggregation
  return aggregation === 'sum' ? 'SUM' : aggregation === 'count' ? 'COUNT' : 'AVG'
})
const filterSummary = computed(() => {
  const filters = currentView.value?.filters ?? props.filters
  const method = filters.aggregation === 'sum' ? '求和' : filters.aggregation === 'count' ? '计数' : '平均值'
  const dateRange = props.dateWindow
    ? `（${props.dateWindow.dateFrom} 至 ${props.dateWindow.dateTo}）`
    : ''
  const businessFilter = filters.dimensionColumn
    ? `${filters.dimensionColumn}：${filters.dimensionValue || '全部'}`
    : '业务筛选：全部'
  return `${filters.dateColumn || '场景指标'} · 最近 ${filters.period} 天${dateRange} · ${businessFilter} · ${method}`
})

const visibleCards = computed(() => {
  const measures = new Set(props.metrics.map(metric => metric.id ?? metric.column))
  const cards = currentView.value?.cards ?? props.draftCards ?? defaultCards(selectedMeasures(props.filters))
  const allowed = cards.filter(card => measures.has(card.kind === 'segment-change' ? card.analysis.measureColumn : card.id))
  const known = new Set(allowed.map(cardKey))
  const missing = defaultCards([...measures]).filter(card => !known.has(cardKey(card)))
  return [...allowed, ...missing]
})

function metricFor(id: string): SnapshotMetric | undefined {
  return props.metrics.find(metric => (metric.id ?? metric.column) === id)
}

function targetFor(id: string): MetricTarget | undefined {
  return props.filters.metricTargets?.[id]
}

function chartType(id: string): MetricChartType {
  return props.filters.chartTypes?.[id] ?? 'line'
}

function targetProgress(id: string) {
  const target = targetFor(id)
  if (!target) return null
  const metric = metricFor(id)
  const values = metric?.chartTrend?.map(point => point.value) ?? metric?.summary.trend.map(point => point.value) ?? []
  return metricTargetDescription(target, values, value => formatMetricValue(metric, value))
}

function selectedMeasures(filters: DashboardFilters): string[] {
  return [...filters.selectedMeasures, ...(filters.derivedMeasures ?? [])]
}

function metricLabel(id: string): string {
  return metricFor(id)?.column ?? id
}

function formatMetricValue(metric: SnapshotMetric | undefined, value: number): string {
  if (metric?.format === 'currency') return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (metric?.format === 'percent') return `${value.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`
  return formatValue(value)
}

function cardKey(card: DashboardCard): string {
  return `${card.kind}:${card.id}`
}

function segmentChartHeight(count: number): number {
  return Math.max(60, Math.min(count, 6) * 30 + 16)
}

function segmentBarWidth(change: number, segments: Array<{ change: number }>): number {
  const maximum = Math.max(1, ...segments.map(segment => Math.abs(segment.change)))
  return Math.max(2, Math.abs(change) / maximum * 160)
}

function segmentBarX(change: number, segments: Array<{ change: number }>): number {
  return change < 0 ? 390 - segmentBarWidth(change, segments) : 390
}

function saveView(): void {
  const name = newViewName.value.trim()
  if (!name) return
  emit('save', name)
  newViewName.value = ''
}

function saveFilterPreset(): void {
  const name = newFilterPresetName.value.trim()
  if (!name) return
  emit('create-filter-preset', name)
  newFilterPresetName.value = ''
}

function beginFilterPresetRename(id: string, name: string): void {
  filterPresetRenameId.value = id
  filterPresetRenameName.value = name
}

function finishFilterPresetRename(id: string): void {
  const name = filterPresetRenameName.value.trim()
  if (!name) return
  emit('rename-filter-preset', id, name)
  filterPresetRenameId.value = null
}

function beginRename(id: string, name: string): void {
  renameId.value = id
  renameName.value = name
}

function finishRename(id: string): void {
  const name = renameName.value.trim()
  if (!name) return
  emit('rename', id, name)
  renameId.value = null
}

function addAnnotation(): void {
  const note = annotationText.value.trim()
  if (!note) return
  emit('annotation', note)
  annotationText.value = ''
}

function startDrag(event: DragEvent, key: string): void {
  if (props.readOnly || isDisplayMode.value || !event.dataTransfer) return
  draggedCard.value = key
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', key)
}

function dropCard(event: DragEvent, targetIndex: number): void {
  if (props.readOnly || isDisplayMode.value) return
  event.preventDefault()
  const sourceKey = draggedCard.value ?? event.dataTransfer?.getData('text/plain')
  if (!sourceKey) return
  const cards = [...visibleCards.value]
  const sourceIndex = cards.findIndex(card => cardKey(card) === sourceKey)
  if (sourceIndex < 0 || sourceIndex === targetIndex) return
  const [card] = cards.splice(sourceIndex, 1)
  if (!card) return
  cards.splice(targetIndex, 0, card)
  emit('layout', cards)
  draggedCard.value = null
}

interface CanvasTrendPoint {
  date: string
  label: string
  value: number | null
}

function chartTrend(id: string): CanvasTrendPoint[] {
  const metric = metricFor(id)
  const points: CanvasTrendPoint[] = metric?.chartTrend
    ? metric.chartTrend.map(point => ({ date: point.date, label: point.date, value: point.value }))
    : (metric?.summary.trend ?? []).map(point => ({ ...point, date: '' }))
  if (!locatedEvent.value) return points
  const focused = eventFocusedPoints(points, locatedEvent.value)
  return focused.length ? focused : points
}

function isScenarioMetric(id: string): boolean {
  const metric = metricFor(id)
  return Boolean(metric?.format && metric.chartTrend === undefined)
}

function chartData(id: string): ChartDataTable {
  const scenario = isScenarioMetric(id)
  const { dateColumn, aggregation, dimensionColumn, dimensionValue } = props.filters
  return buildChartDataTable(chartTrend(id), {
    metricName: metricFor(id)?.column ?? id,
    dateColumn: scenario ? '' : dateColumn,
    aggregation: scenario ? '派生计算（场景指标）' : aggregation === 'sum' ? '求和' : aggregation === 'count' ? '计数' : '平均值',
    dimensionColumn: scenario ? '不适用（场景指标）' : dimensionColumn,
    dimensionValue: scenario ? '不适用（场景指标）' : dimensionValue
  })
}

function downloadChartCsv(id: string): void {
  if (!hasChartData(id)) return
  const csv = buildChartDataCsv(chartData(id))
  const blobUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = blobUrl
  const filename = (metricFor(id)?.column ?? id).replace(/[\\/:*?"<>|]/g, '-').slice(0, 80) || '图表'
  link.download = `${filename}-图表数据.csv`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000)
}

function eventFocusedPoints(points: CanvasTrendPoint[], event: BusinessEvent): CanvasTrendPoint[] {
  const start = new Date(`${event.startDate}T00:00:00Z`)
  const end = new Date(`${event.endDate}T00:00:00Z`)
  start.setUTCDate(start.getUTCDate() - 1)
  end.setUTCDate(end.getUTCDate() + 1)
  const from = start.toISOString().slice(0, 10)
  const to = end.toISOString().slice(0, 10)
  return points.filter(point => point.date >= from && point.date <= to)
}

async function downloadChart(id: string, event: MouseEvent): Promise<void> {
  const chart = (event.currentTarget as HTMLElement).closest('article')?.querySelector('svg')
  if (!(chart instanceof SVGSVGElement)) return
  const points = chartTrend(id)
  const { dateColumn, period, aggregation, dimensionColumn, dimensionValue, smoothingWindow, missingDatePolicy } = props.filters
  const monthly = period > 45 && !smoothingWindow
  const visibleDates = points.flatMap(point => point.date ? [point.date] : [])
  const visibleStart = visibleDates[0] ?? ''
  const visibleEnd = visibleDates.at(-1) ?? ''
  const formatDate = (date: string) => monthly ? date.slice(0, 7) : date
  const visibleRange = visibleStart
    ? visibleStart === visibleEnd ? formatDate(visibleStart) : `${formatDate(visibleStart)} 至 ${formatDate(visibleEnd)}`
    : '当前趋势范围'
  const timeRange = props.dateWindow && !locatedEvent.value
    ? `${props.dateWindow.dateFrom} 至 ${props.dateWindow.dateTo}`
    : visibleRange
  const method = aggregation === 'sum' ? '求和' : aggregation === 'count' ? '计数' : '平均值'
  const filters = [
    `日期列：${dateColumn || '场景指标'}`,
    `最近 ${period} 天`,
    `聚合方式：${method}`,
    dimensionColumn ? `${dimensionColumn}：${dimensionValue || '全部'}` : '业务筛选：全部',
    ...(monthly && props.dateWindow ? [`日级筛选窗口：${props.dateWindow.dateFrom} 至 ${props.dateWindow.dateTo}`] : []),
    ...(smoothingWindow && aggregation !== 'average' ? [`移动平均：${smoothingWindow} 日（画布显示原始趋势）`, `缺失日期${missingDatePolicy === 'zero' ? '补零' : '留空'}`] : [])
  ]
  if (locatedEvent.value) {
    const metric = metricFor(id)
    const fullPoints: CanvasTrendPoint[] = metric?.chartTrend
      ? metric.chartTrend.map(point => ({ date: point.date, label: point.date, value: point.value }))
      : (metric?.summary.trend ?? []).map(point => ({ ...point, date: '' }))
    const focused = eventFocusedPoints(fullPoints, locatedEvent.value)
    filters.push(focused.length
      ? `业务事件定位：${locatedEvent.value.title}；图中数据点：${visibleRange}`
      : `业务事件定位：${locatedEvent.value.title}；该时段无匹配数据点，当前显示完整趋势：${visibleRange}`)
  }
  chartDownloadError.value = null
  try {
    await downloadChartImage(chart, { title: metricFor(id)?.column ?? id, timeRange, filters })
  } catch (error) {
    chartDownloadError.value = { id, message: error instanceof Error ? error.message : '图表图片下载失败' }
  }
}

function hasChartData(id: string): boolean {
  return chartTrend(id).some(point => point.value !== null && Number.isFinite(point.value))
}

function chartScale(id: string) {
  return metricTargetScale(chartTrend(id).map(point => point.value), targetFor(id), chartType(id) === 'bar')
}

function chartBarWidth(id: string): number {
  return Math.min(36, Math.max(1, 580 / Math.max(1, chartTrend(id).length) * .7))
}

function chartCoordinates(id: string): Array<{ x: number; y: number | null; point: CanvasTrendPoint }> {
  const points = chartTrend(id)
  if (!points.length) return []
  const scale = chartScale(id)
  return points.map((point, index) => ({
    x: chartType(id) === 'bar' ? 30 + (index + .5) * 580 / points.length
      : points.length === 1 ? 320 : 30 + (index / (points.length - 1)) * 580,
    y: point.value === null || !Number.isFinite(point.value) ? null : scale.y(point.value),
    point
  }))
}

function chartPath(id: string): string {
  let open = false
  return chartCoordinates(id).flatMap(point => {
    if (point.y === null) {
      open = false
      return []
    }
    const command = `${open ? 'L' : 'M'}${point.x},${point.y}`
    open = true
    return [command]
  }).join(' ')
}

function eventPoints(id: string): BusinessEventPoint[] {
  return chartCoordinates(id).flatMap(point => point.point.date ? [{ date: point.point.date, x: point.x }] : [])
}

function locateEvent(event: BusinessEvent): void {
  selectedEventId.value = event.id
  locatedEventId.value = event.id
  emit('event-locate', event)
}

function clearEventLocation(): void {
  locatedEventId.value = null
  emit('event-clear')
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
}

function formatSignedAmount(value: number): string {
  return `${value > 0 ? '+' : ''}${formatValue(value)}`
}

function formatChange(value: number | null): string {
  if (value === null) return '暂无变化数据'
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}% 对比上一期间`
}

function changeClass(value: number | null): string {
  if (value === null) return 'is-neutral'
  return value >= 0 ? 'is-positive' : 'is-negative'
}

function previousValue(id: string): string {
  const metric = metricFor(id)
  const value = metric?.summary.previousValue
  return value === null || value === undefined ? '无数据' : formatMetricValue(metric, value)
}

async function copyShareUrl(): Promise<void> {
  if (!props.shareUrl || !navigator.clipboard?.writeText) return
  try {
    await navigator.clipboard.writeText(props.shareUrl)
  } catch {
    // The URL remains visible and selectable when clipboard access is unavailable.
  }
}

function enterDisplayMode(): void {
  if (dashboardRoot.value) void requestDisplayMode(dashboardRoot.value)
}

function exitDisplayMode(): void {
  void leaveDisplayMode()
}
</script>

<style scoped>
.dashboard-views {
  --view-bg: var(--bg-panel, #0d172a);
  --view-raised: var(--bg-panel-elevated, #13203a);
  --view-border: var(--border-panel, rgba(56, 189, 248, .2));
  --view-text: var(--text-primary, #f8fafc);
  --view-soft: var(--text-secondary, #cbd5e1);
  --view-muted: var(--text-muted, #7c90ab);
  --view-accent: var(--accent-primary, #22d3ee);
  display: grid;
  gap: 14px;
  color: var(--view-text);
}

.dashboard-views.is-display-mode {
  position: fixed;
  inset: 0;
  z-index: 10000;
  box-sizing: border-box;
  width: 100%;
  height: 100vh;
  min-height: 100dvh;
  overflow: auto;
  align-content: start;
  padding: clamp(16px, 3vw, 40px);
  background: var(--bg-stage-radial, none), var(--bg-canvas, #050a15);
}

.dashboard-views.is-display-mode .dashboard-canvas {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr));
  gap: 18px;
}

.dashboard-views.is-display-mode .canvas-card {
  padding: clamp(18px, 2vw, 28px);
}

.views-heading,
.view-actions,
.card-heading,
.metric-comparison,
.annotation-heading,
.share-url-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.views-heading,
.view-manager,
.view-summary,
.share-url-row,
.canvas-card,
.annotations-panel,
.canvas-empty {
  border: 1px solid var(--view-border);
  border-radius: 13px;
  background: var(--view-bg);
  box-shadow: var(--shadow-panel, 0 12px 32px -16px rgba(2, 6, 23, .7));
}

.views-heading { padding: 17px 20px; }
.views-heading h2 { margin: 2px 0 0; font-size: 19px; letter-spacing: -.025em; }
.eyebrow,.chart-eyebrow { margin: 0; color: var(--view-accent); font-size: 9px; font-weight: 750; letter-spacing: .13em; text-transform: uppercase; }
.source-name { margin: 4px 0 0; color: var(--view-muted); font-size: 11px; }
.view-actions { justify-content: end; flex-wrap: wrap; }
.readonly-events,.event-location { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; }
.readonly-events label { display: flex; align-items: center; gap: 4px; }
.event-location { justify-content: space-between; color: var(--view-soft); }

.primary-button,.secondary-button,.saved-view-tools button,.rename-form button,.annotation-form button,.share-url-row button {
  border: 1px solid var(--view-border);
  border-radius: 8px;
  padding: 9px 12px;
  color: var(--view-text);
  background: var(--view-raised);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
}
.primary-button { border-color: transparent; color: #05121d; background: var(--view-accent); }
button:disabled { cursor: not-allowed; opacity: .45; }
.view-manager { display: grid; grid-template-columns: minmax(240px, .8fr) minmax(0, 1.6fr); gap: 20px; padding: 16px 18px; }
.save-view-form { display: grid; align-content: start; gap: 8px; }
.save-view-form > label,.saved-views-title,.share-url-row > label { color: var(--view-muted); font-size: 10px; font-weight: 700; letter-spacing: .04em; }
.save-row { display: flex; gap: 8px; }
.save-row input,.rename-form input,.annotation-form input,.share-url-row input {
  min-width: 0;
  border: 1px solid var(--view-border);
  border-radius: 8px;
  padding: 9px 10px;
  color: var(--view-text);
  background: var(--view-raised);
  font: inherit;
  font-size: 11px;
}
.save-row input { flex: 1; }
.saved-views { min-width: 0; }
.saved-views-title { margin-bottom: 7px; }
.saved-view-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: 7px; }
.saved-view { min-width: 0; border: 1px solid var(--view-border); border-radius: 9px; padding: 7px; background: var(--view-raised); }
.saved-view.active { border-color: var(--view-accent); box-shadow: inset 0 0 0 1px var(--view-accent); }
.saved-view-select { width: 100%; display: grid; gap: 3px; text-align: left; border: 0; padding: 3px; color: var(--view-text); background: transparent; font: inherit; cursor: pointer; }
.saved-view-select span { overflow: hidden; font-size: 11px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.saved-view-select small { color: var(--view-muted); font-size: 9px; }
.saved-view-tools { display: flex; gap: 4px; margin-top: 5px; }
.saved-view-tools button { padding: 4px 6px; font-size: 9px; }
.rename-form { display: flex; gap: 5px; margin-top: 7px; }
.rename-form input { flex: 1; padding: 6px; }
.rename-form button { padding: 5px 6px; font-size: 9px; }
.filter-presets-panel { display: grid; gap: 12px; border: 1px solid var(--view-border); border-radius: 13px; padding: 14px 17px; background: var(--view-bg); box-shadow: var(--shadow-panel, 0 12px 32px -16px rgba(2, 6, 23, .7)); }
.filter-presets-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.filter-presets-heading h3 { margin: 3px 0 0; font-size: 13px; }
.filter-presets-heading p { margin: 0; color: var(--view-muted); font-size: 10px; }
.filter-presets-heading strong { color: var(--view-accent); font-size: 11px; }
.filter-preset-save-form { display: grid; gap: 7px; }
.filter-preset-save-form > label { color: var(--view-muted); font-size: 10px; font-weight: 700; }
.filter-preset-save-row { display: flex; gap: 8px; }
.filter-preset-save-row input,.filter-preset-rename-form input { min-width: 0; border: 1px solid var(--view-border); border-radius: 8px; padding: 9px 10px; color: var(--view-text); background: var(--view-raised); font: inherit; font-size: 11px; }
.filter-preset-save-row input { flex: 1; }
.filter-preset-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr)); gap: 7px; }
.dashboard-filter-preset { min-width: 0; border: 1px solid var(--view-border); border-radius: 9px; padding: 7px; background: var(--view-raised); }
.dashboard-filter-preset.active { border-color: var(--view-accent); box-shadow: inset 0 0 0 1px var(--view-accent); }
.filter-preset-select { width: 100%; display: grid; gap: 3px; text-align: left; border: 0; padding: 3px; color: var(--view-text); background: transparent; font: inherit; cursor: pointer; }
.filter-preset-select span { overflow: hidden; font-size: 11px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.filter-preset-select small { overflow: hidden; color: var(--view-muted); font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }
.filter-preset-tools { display: flex; gap: 4px; margin-top: 5px; }
.filter-preset-tools button,.filter-preset-rename-form button { border: 1px solid var(--view-border); border-radius: 7px; padding: 4px 6px; color: var(--view-text); background: var(--view-bg); font: inherit; font-size: 9px; cursor: pointer; }
.filter-preset-rename-form { display: flex; gap: 5px; margin-top: 7px; }
.filter-preset-rename-form input { flex: 1; padding: 6px; }
.filter-preset-empty { margin: 0; color: var(--view-muted); font-size: 10px; }
.view-summary { display: grid; grid-template-columns: minmax(180px, .8fr) minmax(0, 1.2fr); gap: 16px; padding: 12px 17px; }
.view-summary > div { display: grid; gap: 4px; min-width: 0; }
.summary-label { color: var(--view-muted); font-size: 9px; font-weight: 750; letter-spacing: .1em; text-transform: uppercase; }
.view-summary strong { overflow-wrap: anywhere; color: var(--view-soft); font-size: 11px; font-weight: 600; }
.share-url-row { display: flex; flex-wrap: wrap; padding: 10px 14px; }
.share-url-row input { flex: 1; }
.dashboard-canvas { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); align-items: stretch; gap: 12px; }
.canvas-card { min-width: 0; padding: 17px 18px; }
.canvas-card[draggable="true"] { cursor: grab; }
.canvas-card[draggable="true"]:active { cursor: grabbing; }
.card-heading { align-items: start; }
.card-heading h3 { min-width: 0; margin: 0; overflow: hidden; color: var(--view-soft); font-size: 13px; font-weight: 650; text-overflow: ellipsis; }
.card-heading > span { flex: none; border: 1px solid var(--view-border); border-radius: 5px; padding: 4px 6px; color: var(--view-muted); font: 700 9px ui-monospace,monospace; }
.metric-value { margin: 17px 0 5px; overflow: hidden; font-size: clamp(27px, 3vw, 37px); font-weight: 760; letter-spacing: -.045em; text-overflow: ellipsis; white-space: nowrap; }
.metric-change { margin: 0 0 15px; font-size: 11px; font-weight: 650; }
.is-positive { color: var(--accent-success, #34d399); }.is-negative { color: var(--accent-danger, #fb7185); }.is-neutral { color: var(--view-muted); }
.metric-comparison { align-items: baseline; padding-top: 10px; border-top: 1px solid var(--grid-line, rgba(148,163,184,.12)); color: var(--view-muted); font-size: 9px; }
.metric-comparison strong { flex: none; color: var(--view-soft); font-size: 11px; }
.metric-target-progress { display: grid; gap: 5px; margin-top: 12px; border-top: 1px solid var(--grid-line, rgba(148,163,184,.12)); padding-top: 12px; color: var(--view-muted); font-size: 11px; line-height: 1.5; }
.metric-target-progress strong { color: var(--view-soft); font-size: 12px; }
.metric-target-progress.target-met strong,.metric-target-progress.target-at strong { color: var(--accent-success, #34d399); }
.metric-target-progress.target-missed strong { color: var(--accent-warning, #fbbf24); }
.chart-card-heading { align-items: center; margin-bottom: 8px; }
.chart-card-heading > div { display: grid; gap: 4px; min-width: 0; }
.chart-card-heading .chart-actions { display: flex; align-items: center; justify-content: end; flex-wrap: wrap; gap: 6px; }
.chart-actions span { color: var(--view-muted); font: 700 9px ui-monospace,monospace; }
.chart-actions select { border: 1px solid var(--view-border); border-radius: 6px; padding: 5px; color: var(--view-soft); background: var(--view-raised); font: inherit; font-size: 10px; }
.chart-download { padding: 5px 7px; white-space: nowrap; }
.chart-download-error { margin: 4px 0; color: var(--accent-danger, #fb7185); font-size: 11px; }
.chart-data { margin-top: 12px; border-top: 1px solid var(--view-border); padding-top: 10px; }
.chart-data-help { margin: 0 0 8px; color: var(--view-muted); font-size: 11px; line-height: 1.6; }
.chart-data-scroll { max-height: 320px; overflow: auto; border: 1px solid var(--view-border); border-radius: 6px; }
.chart-data table { width: 100%; border-collapse: collapse; color: var(--view-soft); font-size: 11px; white-space: pre; }
.chart-data th,.chart-data td { padding: 8px 10px; border-bottom: 1px solid var(--view-border); text-align: left; font-variant-numeric: tabular-nums; }
.chart-data th { position: sticky; top: 0; background: var(--view-raised); }
.chart-data td:nth-child(4) { text-align: right; }
.chart-eyebrow { font-size: 8px; }
.chart-card svg { display: block; width: 100%; height: auto; overflow: visible; }
.segment-change-card .card-heading > div { display: grid; gap: 4px; min-width: 0; }
.segment-card-total { display: flex; align-items: baseline; gap: 10px; margin: 13px 0 5px; color: var(--view-muted); font-size: 10px; }
.segment-card-total strong { font-size: 12px; }
.segment-card-chart { display: block; width: 100%; height: auto; margin-top: 7px; }
.segment-card-zero { stroke: var(--grid-line, rgba(148,163,184,.2)); stroke-width: 1; stroke-dasharray: 3 4; }
.segment-card-label,.segment-card-value { fill: var(--view-soft); font-size: 10px; }
.segment-card-value { font-variant-numeric: tabular-nums; }
.segment-card-positive { fill: var(--view-accent); }.segment-card-negative { fill: var(--accent-danger, #fb7185); }
.segment-card-more { margin: 3px 0 0; color: var(--view-muted); font-size: 9px; }
.grid-line { stroke: var(--grid-line, rgba(148,163,184,.12)); stroke-width: 1; }
.chart-series { fill: none; stroke: var(--view-accent); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.chart-dot { fill: var(--accent-secondary, #818cf8); stroke: var(--view-bg); stroke-width: 2; }
.chart-bar { fill: var(--view-accent); }
.chart-target-line { stroke: var(--accent-warning, #fbbf24); stroke-width: 2; stroke-dasharray: 8 5; }
.chart-target-label { fill: var(--accent-warning, #fbbf24); font-size: 11px; font-weight: 650; paint-order: stroke; stroke: var(--view-bg); stroke-width: 3px; stroke-linejoin: round; }
.axis-label { fill: var(--view-muted); font-size: 10px; }
.no-chart-data,.canvas-empty,.annotation-empty { color: var(--view-muted); font-size: 11px; }
.canvas-empty { padding: 24px; text-align: center; }
.annotations-panel { padding: 14px 17px; }
.annotation-heading h3 { margin: 3px 0 0; font-size: 13px; }
.annotation-heading > span { color: var(--view-muted); font: 11px ui-monospace,monospace; }
.annotation-list { display: grid; gap: 6px; margin: 12px 0; padding: 0; list-style: none; }
.annotation-list li { border-left: 2px solid var(--view-accent); padding: 7px 10px; color: var(--view-soft); background: var(--view-raised); font-size: 11px; overflow-wrap: anywhere; }
.annotation-empty { margin: 11px 0; }
.annotation-form { display: flex; gap: 8px; margin-top: 10px; }
.annotation-form input { flex: 1; }

@media (max-width: 760px) {
  .views-heading { align-items: start; flex-direction: column; }
  .view-actions { justify-content: start; }
  .view-manager { grid-template-columns: 1fr; }
}
@media (max-width: 520px) {
  .view-summary { grid-template-columns: 1fr; }
  .save-row,.filter-preset-save-row,.annotation-form { align-items: stretch; flex-direction: column; }
  .share-url-row { align-items: stretch; flex-direction: column; }
  .share-url-row input { width: 100%; }
  .filter-presets-heading { align-items: start; flex-direction: column; }
}
</style>
