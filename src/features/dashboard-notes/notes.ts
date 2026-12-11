export interface DashboardNote {
  id: string
  createdAt: string
  conclusion: string
  owner: string
  nextActions: string
}

const storageKeyPrefix = 'metricdeck:dashboard-notes:v1:'

export function dashboardNotesStorageKey(dashboardId: string): string {
  return `${storageKeyPrefix}${encodeURIComponent(dashboardId)}`
}

export function loadDashboardNotes(dashboardId: string): DashboardNote[] {
  const storage = getStorage()
  if (!storage) return []

  try {
    const saved: unknown = JSON.parse(storage.getItem(dashboardNotesStorageKey(dashboardId)) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved
      .filter(isDashboardNote)
      .sort(compareDashboardNotes)
  } catch {
    return []
  }
}

export function saveDashboardNote(dashboardId: string, note: DashboardNote): DashboardNote[] {
  const storage = getStorage()
  if (!storage) throw new Error('浏览器存储不可用')

  const notes = [...loadDashboardNotes(dashboardId), note]
    .sort(compareDashboardNotes)
  storage.setItem(dashboardNotesStorageKey(dashboardId), JSON.stringify(notes))
  return notes
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function isDashboardNote(value: unknown): value is DashboardNote {
  if (!value || typeof value !== 'object') return false
  const note = value as Record<string, unknown>
  return typeof note.id === 'string' && typeof note.createdAt === 'string' &&
    Number.isFinite(Date.parse(note.createdAt)) && typeof note.conclusion === 'string' &&
    typeof note.owner === 'string' && typeof note.nextActions === 'string'
}

function compareDashboardNotes(left: DashboardNote, right: DashboardNote): number {
  const dateOrder = Date.parse(right.createdAt) - Date.parse(left.createdAt)
  return dateOrder || right.id.localeCompare(left.id)
}
