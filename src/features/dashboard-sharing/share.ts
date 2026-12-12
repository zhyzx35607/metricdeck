export {
  createDashboardShareSnapshot,
  duplicateDashboardShareSnapshot,
  isDashboardShareSnapshot,
  type DashboardShareFilters,
  type DashboardShareSnapshot,
  type DashboardShareSnapshotDraft,
  type DashboardShareSnapshotOptions,
  type DashboardShareRefreshStatus
} from '../dashboard-share-snapshot/snapshot'
export {
  loadManagedDashboardShares,
  publishDashboardShare,
  readDashboardShare,
  revokeDashboardShare,
  updateDashboardShare,
  type ManagedDashboardShare
} from './shareApi'

import type { DashboardShareSnapshot } from '../dashboard-share-snapshot/snapshot'

/** Build a share URL from the current app URL and a frozen dashboard snapshot. */
export function createDashboardShareUrl(snapshot: DashboardShareSnapshot, currentUrl: string): string {
  const baseUrl = currentUrl.split('#', 1)[0] ?? currentUrl
  return `${baseUrl}#dashboard-share=${encodeURIComponent(snapshot.id)}`
}

/** Read the opaque share ID from a full URL or its hash fragment. */
export function dashboardShareIdFromUrl(url: string): string | null {
  const hashIndex = url.indexOf('#')
  const hash = hashIndex >= 0 ? url.slice(hashIndex + 1) : url.replace(/^#/, '')
  const entry = hash.split('&').find(part => part.startsWith('dashboard-share='))
  if (!entry) return null
  try {
    const id = decodeURIComponent(entry.slice('dashboard-share='.length))
    return id || null
  } catch {
    return null
  }
}
