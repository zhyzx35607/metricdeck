<template>
  <section class="dashboard-notes" :aria-label="`仪表盘 ${dashboardTitle} 的会议备注`" data-testid="dashboard-notes">
    <header class="notes-heading">
      <div>
        <h2>会议备注</h2>
        <p>记录本次复盘结论、负责人和后续行动</p>
      </div>
      <div class="notes-actions">
        <button
          type="button"
          class="notes-button notes-button-primary"
          data-testid="dashboard-notes-edit"
          :aria-expanded="editorOpen"
          @click="openEditor"
        >
          {{ editorOpen ? '继续编辑' : '新增备注' }}
        </button>
        <button
          type="button"
          class="notes-button"
          data-testid="dashboard-notes-open-history"
          :aria-expanded="historyOpen"
          @click="historyOpen = !historyOpen"
        >
          {{ historyOpen ? '隐藏历史' : `历史记录（${notes.length}）` }}
        </button>
      </div>
    </header>

    <form v-if="editorOpen" class="notes-editor" data-testid="dashboard-notes-editor" @submit.prevent="saveNote">
      <label>
        <span>复盘结论</span>
        <textarea
          ref="conclusionInput"
          v-model="draft.conclusion"
          rows="3"
          maxlength="5000"
          placeholder="记录本次讨论形成的结论"
          data-testid="dashboard-notes-conclusion"
        />
      </label>
      <div class="notes-editor-row">
        <label>
          <span>负责人</span>
          <input v-model="draft.owner" maxlength="200" placeholder="姓名或团队" data-testid="dashboard-notes-owner">
        </label>
        <label class="notes-actions-field">
          <span>后续行动</span>
          <textarea
            v-model="draft.nextActions"
            rows="3"
            maxlength="5000"
            placeholder="记录下一步行动和计划"
            data-testid="dashboard-notes-actions"
          />
        </label>
      </div>
      <p v-if="message" class="notes-message" role="status">{{ message }}</p>
      <div class="notes-editor-footer">
        <span>保存时自动记录日期</span>
        <div class="notes-actions">
          <button type="button" class="notes-button" @click="editorOpen = false">收起</button>
          <button type="submit" class="notes-button notes-button-primary" data-testid="dashboard-notes-save">保存本次备注</button>
        </div>
      </div>
    </form>

    <section v-if="historyOpen" class="notes-history" aria-label="会议备注历史" data-testid="dashboard-notes-history">
      <p v-if="notes.length === 0" class="notes-empty">还没有历史备注。保存本次讨论后，这里会按时间展示记录。</p>
      <ol v-else>
        <li v-for="note in notes" :key="note.id" class="notes-entry" data-testid="dashboard-note-history-item" :data-note-id="note.id">
          <div class="notes-entry-heading">
            <time :datetime="note.createdAt">{{ formatDate(note.createdAt) }}</time>
            <span v-if="note.owner">负责人：{{ note.owner }}</span>
          </div>
          <div v-if="note.conclusion" class="notes-entry-field">
            <h3>复盘结论</h3>
            <p>{{ note.conclusion }}</p>
          </div>
          <div v-if="note.nextActions" class="notes-entry-field">
            <h3>后续行动</h3>
            <p>{{ note.nextActions }}</p>
          </div>
        </li>
      </ol>
    </section>
    <p v-if="savedMessage && !editorOpen" class="notes-message notes-saved-message" role="status">{{ savedMessage }}</p>
  </section>
</template>

<script setup lang="ts">
import { nextTick, reactive, ref, watch } from 'vue'
import { loadDashboardNotes, saveDashboardNote, type DashboardNote } from './notes'

const props = withDefaults(defineProps<{
  dashboardId: string
  dashboardTitle: string
  createAfterPresentation?: number
}>(), { createAfterPresentation: 0 })

const notes = ref(loadDashboardNotes(props.dashboardId))
const editorOpen = ref(false)
const historyOpen = ref(false)
const conclusionInput = ref<HTMLTextAreaElement>()
const draft = reactive({ conclusion: '', owner: '', nextActions: '' })
const message = ref('')
const savedMessage = ref('')

watch(() => props.createAfterPresentation, async (request) => {
  if (!request) return
  openEditor()
  await nextTick()
  conclusionInput.value?.focus()
}, { flush: 'post', immediate: true })

watch(() => props.dashboardId, dashboardId => {
  notes.value = loadDashboardNotes(dashboardId)
  editorOpen.value = false
  historyOpen.value = false
  clearDraft()
})

function openEditor(): void {
  editorOpen.value = true
  historyOpen.value = false
  message.value = ''
  savedMessage.value = ''
}

function saveNote(): void {
  const conclusion = draft.conclusion.trim()
  const owner = draft.owner.trim()
  const nextActions = draft.nextActions.trim()
  if (!conclusion && !owner && !nextActions) {
    message.value = '请至少填写一项会议备注。'
    return
  }

  const note: DashboardNote = {
    id: globalThis.crypto?.randomUUID?.() ?? `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    conclusion,
    owner,
    nextActions
  }

  try {
    notes.value = saveDashboardNote(props.dashboardId, note)
    clearDraft()
    editorOpen.value = false
    historyOpen.value = true
    message.value = ''
    savedMessage.value = '会议备注已保存。'
  } catch {
    message.value = '保存失败，请检查浏览器本地存储空间。'
  }
}

function clearDraft(): void {
  draft.conclusion = ''
  draft.owner = ''
  draft.nextActions = ''
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}
</script>

<style scoped>
.dashboard-notes {
  margin: 22px 28px 28px;
  padding: 20px 22px;
  color: var(--text-primary, #eaf1ff);
  background: var(--panel-bg, rgba(12, 24, 43, 0.84));
  border: 1px solid var(--panel-border, rgba(147, 180, 224, 0.2));
  border-radius: 14px;
}

.notes-heading,
.notes-editor-footer,
.notes-entry-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.notes-heading h2,
.notes-heading p,
.notes-entry-field h3,
.notes-entry-field p {
  margin: 0;
}

.notes-heading h2 { font-size: 18px; }
.notes-heading p,
.notes-editor-footer > span,
.notes-entry-heading,
.notes-empty { color: var(--text-muted, #9eacc1); font-size: 13px; }
.notes-heading p { margin-top: 5px; }
.notes-actions { display: flex; align-items: center; gap: 8px; }
.notes-button {
  min-height: 36px;
  padding: 7px 12px;
  color: inherit;
  font: inherit;
  font-size: 13px;
  background: rgba(120, 153, 195, 0.12);
  border: 1px solid rgba(147, 180, 224, 0.25);
  border-radius: 8px;
  cursor: pointer;
}
.notes-button:hover { background: rgba(120, 153, 195, 0.22); }
.notes-button-primary { color: #07131f; background: #8bd4ff; border-color: #8bd4ff; font-weight: 700; }
.notes-button-primary:hover { background: #a9e0ff; }
.notes-editor { display: grid; gap: 14px; margin-top: 18px; padding-top: 18px; border-top: 1px solid rgba(147, 180, 224, 0.16); }
.notes-editor-row { display: grid; grid-template-columns: minmax(180px, 0.8fr) minmax(260px, 1.2fr); gap: 14px; }
.notes-editor label { display: grid; align-content: start; gap: 7px; color: var(--text-muted, #aebbd0); font-size: 13px; }
.notes-editor input,
.notes-editor textarea {
  width: 100%;
  min-height: 42px;
  padding: 10px 11px;
  color: var(--text-primary, #eaf1ff);
  font: inherit;
  font-size: 14px;
  line-height: 1.5;
  background: rgba(4, 11, 22, 0.44);
  border: 1px solid rgba(147, 180, 224, 0.25);
  border-radius: 8px;
  resize: vertical;
}
.notes-editor input:focus,
.notes-editor textarea:focus { outline: 2px solid #71bff0; outline-offset: 1px; }
.notes-editor textarea::placeholder,
.notes-editor input::placeholder { color: #77879c; }
.notes-editor-footer { margin-top: 2px; }
.notes-message { margin: 0; color: #ffd58a; font-size: 13px; }
.notes-saved-message { margin-top: 12px; color: #9be2bb; }
.notes-history { margin-top: 18px; padding-top: 18px; border-top: 1px solid rgba(147, 180, 224, 0.16); }
.notes-history ol { display: grid; gap: 12px; margin: 0; padding: 0; list-style: none; }
.notes-entry { padding: 15px 16px; background: rgba(4, 11, 22, 0.28); border: 1px solid rgba(147, 180, 224, 0.14); border-radius: 10px; }
.notes-entry-heading { flex-wrap: wrap; }
.notes-entry-heading time { color: var(--text-primary, #eaf1ff); font-weight: 700; }
.notes-entry-field { margin-top: 12px; }
.notes-entry-field h3 { margin-bottom: 4px; color: var(--text-muted, #aebbd0); font-size: 12px; font-weight: 600; }
.notes-entry-field p { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 14px; line-height: 1.55; }
.notes-empty { margin: 0; }

@media (max-width: 760px) {
  .dashboard-notes { margin: 16px 12px 20px; padding: 16px; }
  .notes-heading { align-items: flex-start; flex-direction: column; }
  .notes-editor-row { grid-template-columns: 1fr; }
  .notes-editor-footer { align-items: flex-start; flex-direction: column; }
}
</style>
