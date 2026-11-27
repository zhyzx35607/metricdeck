<template>
  <Teleport to="body">
    <div v-if="open" class="drawer-overlay" data-testid="live-studio-drawer" @click.self="$emit('close')">
      <aside class="studio-drawer" aria-label="Live Studio Configuration Drawer">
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
                <button
                  type="button"
                  class="seg-btn"
                  :class="{ 'is-active': theme === 'cyber-dark' }"
                  data-testid="theme-btn-cyber-dark"
                  @click="$emit('update:theme', 'cyber-dark')"
                >
                  Cyber Dark
                </button>
                <button
                  type="button"
                  class="seg-btn"
                  :class="{ 'is-active': theme === 'clean-light' }"
                  data-testid="theme-btn-clean-light"
                  @click="$emit('update:theme', 'clean-light')"
                >
                  Clean Light
                </button>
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

          <!-- 3. Live Stream Simulation & Snapshot Export -->
          <section class="studio-block">
            <label class="block-label">Live Stream Simulation & Snapshot Export</label>
            <div class="action-row">
              <button
                type="button"
                class="stream-toggle"
                :class="{ 'is-running': liveStream }"
                data-testid="live-stream-toggle"
                @click="$emit('update:liveStream', !liveStream)"
              >
                <span class="pulse-dot" />
                {{ liveStream ? 'Live Stream Active (2.2s)' : 'Start Live Simulation' }}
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
            </div>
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
import { computed, ref, watch } from 'vue'
import type { DashboardDataset, ScaleMode, ScenarioId, ThemeMode } from '../../types/dashboard'
import { validateDashboardJson } from '../../utils/validator'

const props = defineProps<{
  open: boolean
  dataset: DashboardDataset
  activeScenario: ScenarioId
  theme: ThemeMode
  scaleMode: ScaleMode
  liveStream: boolean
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
}>()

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
    id: 'supply-chain',
    name: 'Cross-Border Supply Chain',
    desc: 'Automated berth TEU, cold-chain vault & customs EDI'
  }
]

const draftJson = ref<string>(JSON.stringify(props.dataset, null, 2))

watch(
  () => props.dataset,
  (next) => {
    draftJson.value = JSON.stringify(next, null, 2)
  }
)

const validation = computed(() => validateDashboardJson(draftJson.value))

function resetDraftToCurrent(): void {
  draftJson.value = JSON.stringify(props.dataset, null, 2)
}

function applyValidatedDataset(): void {
  if (validation.value.valid && validation.value.data) {
    emit('apply-dataset', validation.value.data)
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
</style>
