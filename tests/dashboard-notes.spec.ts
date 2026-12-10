// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { dashboardNotesStorageKey, loadDashboardNotes, saveDashboardNote } from '../src/features/dashboard-notes/notes'

describe('dashboard meeting notes persistence', () => {
  afterEach(() => localStorage.clear())

  it('stores notes per dashboard and loads them newest first', () => {
    saveDashboardNote('sales', {
      id: 'older',
      createdAt: '2026-12-09T10:00:00.000Z',
      conclusion: '复盘结论',
      owner: '林琳',
      nextActions: '跟进客户'
    })
    saveDashboardNote('sales', {
      id: 'newer',
      createdAt: '2026-12-10T10:00:00.000Z',
      conclusion: '本次结论',
      owner: '王宁',
      nextActions: '更新方案'
    })

    expect(loadDashboardNotes('sales').map(note => note.id)).toEqual(['newer', 'older'])
    expect(loadDashboardNotes('marketing')).toEqual([])
    expect(localStorage.getItem(dashboardNotesStorageKey('sales'))).toContain('跟进客户')
  })
})
