<template>
  <Teleport to="body">
    <div v-if="open" class="drawer-overlay" data-testid="live-studio-drawer" @click.self="$emit('close')">
      <aside ref="drawer" class="studio-drawer" role="dialog" aria-modal="true" @keydown="trapFocus" aria-label="Live Studio Configuration Drawer">
        <header class="drawer-header">
          <div>
            <span class="drawer-kicker">METRICDECK STUDIO</span>
            <h2 class="drawer-title">Live Telemetry & Layout Workbench</h2>
          </div>
          <button type="button" class="close-btn" data-testid="drawer-close-btn" @click="$emit('close')">
            ✕
          </button>
        </header>

        <div class="drawer-body">
          <section class="studio-block">
            <label class="block-label" for="studio-prompt">Generate a dashboard from a prompt</label>
            <textarea id="studio-prompt" v-model="prompt" placeholder="AI inference gateway with P99 latency, queue depth and model quality" />
            <div class="action-row"><button class="primary-btn" @click="generate">Generate offline preview</button></div>
            <details>
              <summary>Optional compatible gateway</summary>
              <input v-model="endpoint" type="url" aria-label="Gateway endpoint" placeholder="HTTPS chat completions URL" autocomplete="off" />
              <input v-model="model" aria-label="Gateway model" placeholder="Model name" autocomplete="off" />
              <input v-model="apiKey" type="password" aria-label="Gateway key" placeholder="API key (kept in this tab only)" autocomplete="new-password" />
              <button class="secondary-btn"  :disabled="pending" @click="generateRemote">Generate with gateway</button>
            </details>
            <output v-if="generationMessage" aria-live="polite">{{ generationMessage }}</output>
            <button class="primary-btn" @click="applyDraft">Apply repaired preview</button>
            <label class="block-label">Deterministic repair and diff</label>
            <button class="secondary-btn" @click="repairDraft">Repair current JSON</button>
            <ul v-if="repairChanges.length" class="error-box"><li v-for="item in repairChanges" :key="item">{{ item }}</li></ul>
          </section>
          <!-- 1. Industry Presets -->
          <section class="studio-block">
            <label class="block-label">Industry Preset Scenarios</label>
            <div class="preset-grid">
              <button
                v-for="preset in scenarioOptions"
                :key="preset.id"
                type="button"
                class="preset-card"
                :class="{ 'is-active': activeScenario === preset.id }"
                :data-testid="`preset-btn-${preset.id}`"
                @click="$emit('select-scenario', preset.id)"
              >
                <span class="preset-title">{{ preset.name }}</span>
                <span class="preset-desc">{{ preset.desc }}</span>
              </button>
            </div>
          </section>

          <!-- 2. Theme & Stage Scale Mode -->
          <section class="studio-block two-col">
            <div>
              <label class="block-label">Visual Theme Token</label>
              <div class="segmented-group">
                <button v-for="(label,id) in themes" :key="id" type="button" class="seg-btn"
                  :class="{ 'is-active': theme === id }" :aria-pressed="theme === id" :data-testid="`theme-btn-${id}`"
                  @click="$emit('update:theme', id)">{{ label }}</button>
              </div>
            </div>

            <div>
              <label class="block-label">1920×1080 Stage Scaling</label>
              <div class="segmented-group">
                <button
                  v-for="m in scaleModes"
                  :key="m"
                  type="button"
                  class="seg-btn"
                  :class="{ 'is-active': scaleMode === m }"
                  :data-testid="`scale-btn-${m}`"
                  @click="$emit('update:scaleMode', m)"
                >
                  {{ m.toUpperCase() }}
                </button>
              </div>
            </div>
          </section>

          <section class="studio-block">
            <span class="block-label">Custom palette</span>
            <div class="palette-grid">
              <label v-for="(label,token) in paletteTokens" :key="token">
                <input type="color" :value="palette[token] ?? defaultColors[token]" @input="setColor(token,$event)" /> {{ label }}
              </label>
            </div>
            <button class="secondary-btn" @click="$emit('update:palette', {})">Reset palette</button>
          </section>

          <!-- 3. Live Stream Simulation & Snapshot Export -->
          <section class="studio-block">
            <label class="block-label">Telemetry source &amp; snapshot export</label>
            <select v-model="protocol" aria-label="Telemetry transport">
              <option value="poll">JSON polling</option><option value="sse">Server-sent events</option><option value="websocket">WebSocket</option>
            </select>
            <input v-model.trim="sourceUrl" aria-label="Telemetry endpoint" placeholder="Endpoint URL (blank for simulation)" />
            <output aria-live="polite">{{ sourceError || streamStatus }}</output>
            <div class="action-row">
              <button
                type="button"
                class="stream-toggle"
                :class="{ 'is-running': liveStream }"
                data-testid="live-stream-toggle"
                @click="toggleStream"
              >
                <span class="pulse-dot" />
                {{ liveStream ? 'Stop telemetry' : 'Start telemetry' }}
              </button>

              <button
                type="button"
                class="export-btn"
                data-testid="export-svg-btn"
                @click="$emit('export-svg')"
              >
                Export SVG
              </button>
              <button
                type="button"
                class="export-btn"
                data-testid="export-html-btn"
                @click="$emit('export-html')"
              >
                Export HTML
              </button>
              <button class="export-btn" data-testid="export-png-btn" @click="$emit('export-png')">Export PNG 2×</button>
            </div>
            <output v-if="exportMessage" aria-live="polite">{{ exportMessage }}</output>
          </section>

          <!-- 4. Live JSON Payload Editor with Schema Validator -->
          <section class="studio-block editor-section">
            <div class="editor-head">
              <label class="block-label" for="metricdeck-json-editor">
                Live Dataset JSON Payload (Schema Validated)
              </label>
              <span
                class="validation-pill"
                :class="validation.valid ? 'is-valid' : 'is-invalid'"
                data-testid="json-validation-status"
              >
                {{ validation.valid ? '✓ Schema Valid' : `✕ ${validation.errors.length} Issue(s)` }}
              </span>
            </div>

            <textarea
              id="metricdeck-json-editor"
              v-model="draftJson"
              class="json-textarea"
              spellcheck="false"
              data-testid="json-editor-textarea"
            />

            <ul v-if="!validation.valid" class="error-box" data-testid="json-error-list">
              <li v-for="(err, idx) in validation.errors.slice(0, 4)" :key="idx">
                {{ err }}
              </li>
            </ul>

            <div class="editor-actions">
              <button
                type="button"
                class="secondary-btn"
                data-testid="reset-json-btn"
                @click="resetDraftToCurrent"
              >
                Format & Sync Current
              </button>
              <button
                type="button"
                class="primary-btn"
                :disabled="!validation.valid"
                data-testid="apply-json-btn"
                @click="applyValidatedDataset"
              >
                Apply Dataset to Stage
              </button>
            </div>
          </section>
        </div>
      </aside>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { DashboardDataset, ScaleMode, ScenarioId, ThemeMode } from '../../types/dashboard'
import { diagnoseAndRepair, validateDashboardJson } from '../../utils/validator'
import { generateOffline, generateWithGateway } from '../../services/studioGeneration'
import { streamUrl, type Protocol, type ConnectionStatus, type TelemetrySource } from '../../services/telemetryStream'
import { themes, paletteTokens, type Palette, type PaletteToken } from '../../utils/themes'

const props = defineProps<{
  open: boolean
  dataset: DashboardDataset
  activeScenario: ScenarioId
  theme: ThemeMode
  scaleMode: ScaleMode
  liveStream: boolean
  palette?: Palette
  source?: TelemetrySource
  streamStatus?: ConnectionStatus
  exportMessage?: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'select-scenario', id: ScenarioId): void
  (e: 'update:theme', theme: ThemeMode): void
  (e: 'update:scaleMode', mode: ScaleMode): void
  (e: 'update:liveStream', active: boolean): void
  (e: 'apply-dataset', data: DashboardDataset): void
  (e: 'export-svg'): void
  (e: 'export-html'): void
  (e: 'export-png'): void
  (e: 'update:palette', value: Palette): void
  (e: 'update:source', value: TelemetrySource): void
}>()

const palette = computed(() => props.palette ?? {})
const defaultColors = ref<Palette>({})
function readPalette() {
  const css = getComputedStyle(document.documentElement)
  for (const key of Object.keys(paletteTokens) as PaletteToken[]) defaultColors.value[key] = css.getPropertyValue(key).trim()
}
watch(() => props.theme, readPalette, { flush:'post' })
watch(() => props.palette, readPalette, { flush:'post' })
function setColor(key: PaletteToken, event: Event) {
  emit('update:palette', { ...palette.value, [key]: (event.target as HTMLInputElement).value })
}
const protocol = ref<Protocol>(props.source?.protocol ?? 'poll')
const sourceUrl = ref(props.source?.url ?? ''), sourceError = ref('')
function toggleStream() {
  sourceError.value = ''
  if (props.liveStream) { emit('update:liveStream', false); return }
  try {
    const url = sourceUrl.value ? streamUrl(protocol.value, sourceUrl.value) : ''
    emit('update:source', { protocol:protocol.value, url }); emit('update:liveStream', true)
  } catch { sourceError.value = 'Enter a valid URL for this transport.' }
}
const drawer = ref<HTMLElement>()
let previousFocus: HTMLElement | null = null
function trapFocus(event: KeyboardEvent) {
  if (event.key !== 'Tab') return
  const controls = Array.from(drawer.value?.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, textarea, summary') ?? [])
    .filter(item => item.getClientRects().length)
  const first = controls[0], last = controls.at(-1)
  if(event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  if(!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
const scaleModes: ScaleMode[] = ['fit', 'fill', 'scroll']

const scenarioOptions: Array<{ id: ScenarioId; name: string; desc: string }> = [
  {
    id: 'smart-campus',
    name: 'Eco-Park Spatial & Energy',
    desc: '168k m² occupancy, PV microgrid & HVAC dispatch'
  },
  {
    id: 'ai-compute',
    name: 'AI Compute Fabric',
    desc: '4,096 GPU cluster duty, liquid PUE & RDMA telemetry'
  },
  {
    id: 'finance', name:'Financial Risk & Trading',desc:'Low latency transaction controls and synthetic risk telemetry'
  },
  {
    id: 'revenue-example', name:'Quarterly Revenue Goals',desc:'Seeded cumulative revenue observations for goal pacing'
  },
  {
    id:'agent-eval', name:'Multi-Agent Evaluation',desc:'Synthetic benchmark leaderboard across agent capabilities'
  },
  {
    id: 'supply-chain',
    name: 'Cross-Border Supply Chain',
    desc: 'Automated berth TEU, cold-chain vault & customs EDI'
  }
]

const draftJson = ref<string>(JSON.stringify(props.dataset, null, 2))
const prompt=ref('AI inference gateway with P99 latency and model quality')
const endpoint=ref(''), model=ref(''), apiKey=ref('')
const generationMessage=ref(''), pending=ref(false)
const repairChanges=ref<string[]>([])
let gatewayRequest: AbortController | undefined
function preview(data: DashboardDataset) {
  draftJson.value = JSON.stringify(data,null,2)
  emit('apply-dataset', data)
  emit('close')
}
function generate(){
  const result=generateOffline(prompt.value)
  repairChanges.value=[]
  generationMessage.value=`Offline preview · ${result.scenario}`
  preview(result.data)
}
async function generateRemote(){
  const request = new AbortController()
  gatewayRequest = request
  pending.value = true
  generationMessage.value='Contacting gateway…'
  const key = apiKey.value
  apiKey.value = ''
  const timeout = setTimeout(() => request.abort(), 30000)
  try {
    const result=await generateWithGateway(prompt.value,endpoint.value,model.value,key,request.signal)
    if(request.signal.aborted) return
    repairChanges.value=result.changes
    generationMessage.value=`Gateway preview · repaired ${result.changes.length} fields`
    preview(result.data)
  } catch(e) {
    generationMessage.value=request.signal.aborted ? 'Gateway request cancelled or timed out.' : (e as Error).message
  } finally {
    clearTimeout(timeout)
    if(gatewayRequest === request) { gatewayRequest=undefined; pending.value=false }
  }
}
function applyDraft(){
  const result=validateDashboardJson(draftJson.value)
  if(result.valid && result.data) preview(result.data)
}
function repairDraft(){
  const result=diagnoseAndRepair(draftJson.value,props.activeScenario)
  draftJson.value=JSON.stringify(result.data,null,2)
  repairChanges.value=result.changes
  generationMessage.value=result.changes.length ? 'Repaired JSON is ready to apply.' : 'No repairs needed.'
}
watch(() => props.open, async open => {
  if(open) {
    previousFocus = document.activeElement as HTMLElement | null
    resetDraftToCurrent()
    readPalette()
    await nextTick()
    drawer.value?.querySelector<HTMLElement>('button')?.focus()
  } else {
    gatewayRequest?.abort()
    apiKey.value=''
    previousFocus?.focus()
  }
}, { immediate:true })
watch(() => props.activeScenario, resetDraftToCurrent)
onBeforeUnmount(() => gatewayRequest?.abort())

const validation = computed(() => validateDashboardJson(draftJson.value))

function resetDraftToCurrent(): void {
  draftJson.value = JSON.stringify(props.dataset, null, 2)
}

function applyValidatedDataset(): void {
  if (validation.value.valid && validation.value.data) {
    preview(validation.value.data)
  }
}
</script>

<style scoped>
.drawer-overlay {
  position: fixed;
  inset: 0;
  background: var(--drawer-backdrop);
  backdrop-filter: blur(5px);
  display: flex;
  justify-content: flex-end;
  z-index: 1000;
}

.studio-drawer {
  width: min(540px, 94vw);
  height: 100vh;
  background: var(--bg-panel-elevated);
  border-left: 1px solid var(--border-strong);
  box-shadow: -18px 0 50px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  color: var(--text-primary);
}

.drawer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 18px 22px 14px;
  border-bottom: 1px solid var(--grid-line);
}

.drawer-kicker {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: var(--accent-primary);
}

.drawer-title {
  margin: 3px 0 0;
  font-size: 18px;
  font-weight: 800;
}

.close-btn {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  border: 1px solid var(--border-panel);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 15px;
  cursor: pointer;
}

.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 18px 22px 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.studio-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.studio-block.two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.block-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-secondary);
  letter-spacing: 0.02em;
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.preset-card {
  text-align: left;
  padding: 10px 11px;
  border-radius: 10px;
  border: 1px solid var(--border-panel);
  background: var(--bg-subtle);
  color: var(--text-primary);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: border-color 0.16s ease, transform 0.16s ease;
}

.preset-card:hover {
  transform: translateY(-1px);
  border-color: var(--border-strong);
}

.preset-card.is-active {
  border-color: var(--accent-primary);
  box-shadow: inset 0 0 0 1px var(--accent-primary);
}

.preset-title {
  font-size: 12px;
  font-weight: 800;
}

.preset-desc {
  font-size: 10.5px;
  line-height: 1.35;
  color: var(--text-muted);
}

.segmented-group {
  display: flex;
  background: var(--bg-subtle);
  padding: 3px;
  border-radius: 9px;
  border: 1px solid var(--border-panel);
  margin-top: 6px;
}

.seg-btn {
  flex: 1;
  padding: 6px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}

.seg-btn.is-active {
  background: var(--accent-primary);
  color: #04111f;
}

.action-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.stream-toggle {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 9px;
  border: 1px solid var(--border-panel);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.stream-toggle.is-running {
  border-color: var(--accent-success);
  color: var(--accent-success);
}

.pulse-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}

.export-btn {
  padding: 9px 13px;
  border-radius: 9px;
  border: 1px solid var(--border-panel);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.export-btn:hover {
  border-color: var(--accent-primary);
  color: var(--accent-primary);
}

.editor-section {
  flex: 1;
  min-height: 290px;
}

.editor-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.validation-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
}

.validation-pill.is-valid {
  color: var(--accent-success);
  background: rgba(52, 211, 153, 0.14);
}

.validation-pill.is-invalid {
  color: var(--accent-danger);
  background: rgba(251, 113, 133, 0.15);
}

.json-textarea {
  flex: 1;
  width: 100%;
  min-height: 220px;
  resize: vertical;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--border-panel);
  background: var(--bg-stage);
  color: var(--text-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.45;
}

.error-box {
  margin: 0;
  padding: 8px 12px 8px 26px;
  border-radius: 8px;
  background: rgba(251, 113, 133, 0.12);
  border: 1px solid rgba(251, 113, 133, 0.35);
  color: var(--accent-danger);
  font-size: 11.5px;
}

.editor-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.secondary-btn,
.primary-btn {
  padding: 9px 15px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.secondary-btn {
  background: var(--bg-subtle);
  border: 1px solid var(--border-panel);
  color: var(--text-secondary);
}

.primary-btn {
  background: var(--accent-primary);
  border: 1px solid var(--accent-primary);
  color: #04111f;
}

.primary-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.palette-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:13px; }
.studio-block details input { display:block; width:100%; margin:6px 0; }
.segmented-group { flex-wrap:wrap; }
</style>
