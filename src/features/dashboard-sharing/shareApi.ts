import {
  isDashboardShareSnapshot,
  type DashboardShareSnapshot
} from '../dashboard-share-snapshot/snapshot'

const endpoint = '/api/dashboard-shares'
const managedSharesStorageKey = 'metricdeck.dashboard-shares.managed.v1'

export interface ManagedDashboardShare {
  id: string
  manageKey: string
  snapshot: DashboardShareSnapshot
}

interface ShareResponse {
  snapshot?: unknown
}

/** Publish a frozen snapshot and retain its management key in this browser. */
export async function publishDashboardShare(snapshot: DashboardShareSnapshot): Promise<ManagedDashboardShare> {
  const share: ManagedDashboardShare = {
    id: snapshot.id,
    manageKey: createManageKey(),
    snapshot
  }

  saveManagedShares([share, ...loadManagedDashboardShares().filter(item => item.id !== share.id)])

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshot, manageKey: share.manageKey })
    })
    if (!response.ok) throw new Error(`分享创建失败（${response.status}）`)
    return share
  } catch (error) {
    saveManagedShares(loadManagedDashboardShares().filter(item => item.id !== share.id))
    throw error
  }
}

/** Fetch a public snapshot by its share ID. A missing or revoked link returns null. */
export async function readDashboardShare(id: string): Promise<DashboardShareSnapshot | null> {
  const response = await fetch(`${endpoint}/${encodeURIComponent(id)}`)
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`分享读取失败（${response.status}）`)

  const result: unknown = await response.json()
  if (!isRecord(result) || !isDashboardShareSnapshot((result as ShareResponse).snapshot)) return null
  return (result as { snapshot: DashboardShareSnapshot }).snapshot
}

/** Replace a share snapshot while retaining its existing management key. */
export async function updateDashboardShare(snapshot: DashboardShareSnapshot): Promise<boolean> {
  const share = loadManagedDashboardShares().find(item => item.id === snapshot.id)
  if (!share) return false

  const response = await fetch(`${endpoint}/${encodeURIComponent(snapshot.id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Share-Key': share.manageKey
    },
    body: JSON.stringify({ snapshot })
  })
  if (!response.ok) throw new Error(`分享更新失败（${response.status}）`)

  saveManagedShares(loadManagedDashboardShares().map(item =>
    item.id === snapshot.id ? { ...item, snapshot } : item
  ))
  return true
}

/** Revoke a link using the key saved with the share that created it. */
export async function revokeDashboardShare(id: string): Promise<boolean> {
  const share = loadManagedDashboardShares().find(item => item.id === id)
  if (!share) return false

  const response = await fetch(`${endpoint}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { 'X-Share-Key': share.manageKey }
  })
  if (!response.ok && response.status !== 404) throw new Error(`分享失效失败（${response.status}）`)

  saveManagedShares(loadManagedDashboardShares().filter(item => item.id !== id))
  return true
}

/** Return shares managed from this browser. The secret key is never part of a share URL. */
export function loadManagedDashboardShares(): ManagedDashboardShare[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(managedSharesStorageKey) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isManagedDashboardShare)
  } catch {
    return []
  }
}

function saveManagedShares(shares: ManagedDashboardShare[]): void {
  localStorage.setItem(managedSharesStorageKey, JSON.stringify(shares))
}

function isManagedDashboardShare(value: unknown): value is ManagedDashboardShare {
  return isRecord(value) && typeof value.id === 'string' && typeof value.manageKey === 'string' &&
    isDashboardShareSnapshot(value.snapshot) && value.snapshot.id === value.id
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function createManageKey(): string {
  const bytes = new Uint8Array(32)
  globalThis.crypto.getRandomValues(bytes)
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}
