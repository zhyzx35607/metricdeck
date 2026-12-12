// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cloneScenarioDataset } from '../src/data/presets'
import { createDashboardShareUrl, dashboardShareIdFromUrl } from '../src/features/dashboard-sharing/share'
import {
  loadManagedDashboardShares,
  publishDashboardShare,
  readDashboardShare,
  revokeDashboardShare,
  updateDashboardShare
} from '../src/features/dashboard-sharing/shareApi'
import {
  createDashboardShareSnapshot,
  isDashboardShareSnapshot,
  type DashboardShareSnapshot
} from '../src/features/dashboard-share-snapshot/snapshot'
import { defaultLayout } from '../src/utils/layout'

const shareId = '5a7fbb67-1f49-465f-a21a-3759787e08fb'

function createSnapshot(id = shareId): DashboardShareSnapshot {
  const dataset = cloneScenarioDataset('ai-compute')
  return createDashboardShareSnapshot({
    title: '只读快照',
    dateRange: '最近 30 天',
    dataset,
    theme: 'cyber-dark',
    layout: defaultLayout(dataset.id),
    filters: {
      selectedMetricIds: [dataset.kpis[0]?.id ?? 'cpu'],
      focusedTrendMetricId: dataset.kpis[0]?.id ?? 'cpu',
      focusedBusinessEventId: 'release-event'
    }
  }, { id, now: '2026-12-12T10:00:00.000Z' })
}

function response(status: number, body?: unknown): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => body
  } as Response
}

describe('dashboard sharing', () => {
  afterEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('builds a read-only URL with only the snapshot ID and parses its hash', () => {
    const snapshot = createSnapshot()
    const shareUrl = createDashboardShareUrl(snapshot, 'https://metricdeck.example/dashboard?team=ops#old-view')

    expect(shareUrl).toBe(`https://metricdeck.example/dashboard?team=ops#dashboard-share=${shareId}`)
    expect(dashboardShareIdFromUrl(shareUrl)).toBe(shareId)
    expect(dashboardShareIdFromUrl(`#dashboard-share=${shareId}&view=compact`)).toBe(shareId)
    expect(dashboardShareIdFromUrl('#dashboard-share=%E0%A4%A')).toBeNull()
    expect(shareUrl).not.toContain('manageKey')
  })

  it('captures dataset, layout, and active filters as an independent snapshot', () => {
    const dataset = cloneScenarioDataset('ai-compute')
    const datasetTitle = dataset.title
    const layout = defaultLayout(dataset.id)
    const selectedMetricIds = [dataset.kpis[0]?.id ?? 'cpu']
    const derivedDateRange = { startDate: '2026-12-02', endDate: '2026-12-06' }
    const snapshot = createDashboardShareSnapshot({
      dateRange: '最近 30 天',
      dataset,
      theme: 'cyber-dark',
      layout,
      filters: { selectedMetricIds, derivedDateRange, focusedTrendMetricId: selectedMetricIds[0] }
    }, { id: shareId, now: '2026-12-12T10:00:00.000Z' })

    dataset.title = '后续变更'
    layout[0]!.x = 8
    selectedMetricIds.push('later-metric')
    derivedDateRange.startDate = '2026-12-03'

    expect(snapshot.dataset.title).toBe(datasetTitle)
    expect(snapshot.layout[0]?.x).toBe(0)
    expect(snapshot.filters).toEqual({
      selectedMetricIds: [snapshot.dataset.kpis[0]?.id],
      derivedDateRange: { startDate: '2026-12-02', endDate: '2026-12-06' },
      focusedTrendMetricId: snapshot.dataset.kpis[0]?.id
    })
  })

  it('validates saved date ranges and rejects malformed filter data', () => {
    const snapshot = createSnapshot()

    expect(isDashboardShareSnapshot({
      ...snapshot,
      filters: { ...snapshot.filters, derivedDateRange: { startDate: '', endDate: '2026-12-06' } }
    })).toBe(true)
    expect(isDashboardShareSnapshot({
      ...snapshot,
      filters: { ...snapshot.filters, derivedDateRange: { startDate: '2026-12-02', endDate: 20261206 } }
    })).toBe(false)
  })

  it('publishes the snapshot and retains its management key in the local list only', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response(201, { id: shareId }))
    vi.stubGlobal('fetch', fetchMock)
    const snapshot = createSnapshot()

    const managedShare = await publishDashboardShare(snapshot)
    const request = fetchMock.mock.calls[0]?.[1] as RequestInit
    const body = JSON.parse(String(request.body)) as { snapshot: DashboardShareSnapshot; manageKey: string }

    expect(fetchMock).toHaveBeenCalledWith('/api/dashboard-shares', expect.objectContaining({ method: 'POST' }))
    expect(body.snapshot).toEqual(snapshot)
    expect(body.manageKey).toBe(managedShare.manageKey)
    expect(managedShare.manageKey).toHaveLength(64)
    expect(loadManagedDashboardShares()).toEqual([managedShare])
    expect(createDashboardShareUrl(snapshot, 'https://metricdeck.example/')).not.toContain(managedShare.manageKey)
  })

  it('removes a failed publication from the managed list', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(500)))

    await expect(publishDashboardShare(createSnapshot())).rejects.toThrow('分享创建失败（500）')
    expect(loadManagedDashboardShares()).toEqual([])
  })

  it('reads a published snapshot and returns null for a missing or revoked link', async () => {
    const snapshot = createSnapshot()
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(200, { snapshot }))
      .mockResolvedValueOnce(response(200, { snapshot: null }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(readDashboardShare(shareId)).resolves.toEqual(snapshot)
    await expect(readDashboardShare(shareId)).resolves.toBeNull()
    expect(fetchMock).toHaveBeenNthCalledWith(1, `/api/dashboard-shares/${shareId}`)
  })

  it('updates a managed snapshot with its key and refreshes the managed list', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(201, { id: shareId }))
      .mockResolvedValueOnce(response(204))
    vi.stubGlobal('fetch', fetchMock)
    const original = createSnapshot()
    const updated = { ...original, title: '更新后的快照' }
    const managedShare = await publishDashboardShare(original)

    await expect(updateDashboardShare(updated)).resolves.toBe(true)

    const request = fetchMock.mock.calls[1]?.[1] as RequestInit
    expect(request.method).toBe('PUT')
    expect(new Headers(request.headers).get('X-Share-Key')).toBe(managedShare.manageKey)
    expect(JSON.parse(String(request.body))).toEqual({ snapshot: updated })
    expect(loadManagedDashboardShares()[0]?.snapshot.title).toBe('更新后的快照')
  })

  it('revokes the server link and removes local management access', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(201, { id: shareId }))
      .mockResolvedValueOnce(response(204))
      .mockResolvedValueOnce(response(200, { snapshot: null }))
    vi.stubGlobal('fetch', fetchMock)
    const managedShare = await publishDashboardShare(createSnapshot())

    await expect(revokeDashboardShare(shareId)).resolves.toBe(true)
    await expect(readDashboardShare(shareId)).resolves.toBeNull()

    const revokeRequest = fetchMock.mock.calls[1]?.[1] as RequestInit
    expect(revokeRequest.method).toBe('DELETE')
    expect(new Headers(revokeRequest.headers).get('X-Share-Key')).toBe(managedShare.manageKey)
    expect(fetchMock).toHaveBeenNthCalledWith(3, `/api/dashboard-shares/${shareId}`)
    expect(loadManagedDashboardShares()).toEqual([])
  })
})
