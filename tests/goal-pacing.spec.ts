import { describe, expect, it } from 'vitest'
import { calculateGoalProgress, type MetricGoal } from '../src/features/goal-pacing/goal'

const weekdayGoal: MetricGoal = {
  metricId: 'revenue',
  period: 'month',
  periodStart: '2026-03-01',
  baseline: 100,
  target: 320,
  pacing: 'weekdays'
}

describe('goal pacing', () => {
  it('plans against the elapsed portion of a partial weekday period', () => {
    const progress = calculateGoalProgress(weekdayGoal, [{ date: '2026-03-13', value: 180 }], '2026-03-15')

    expect(progress.elapsedDays).toBe(10)
    expect(progress.remainingDays).toBe(12)
    expect(progress.planned).toBe(200)
    expect(progress.remaining).toBe(140)
    expect(progress.requiredDailyPace).toBeCloseTo(140 / 12)
    expect(progress.projection).toBe(276)
    expect(progress.status).toBe('behind')
  })

  it('marks an already achieved target complete and requires no additional pace', () => {
    const progress = calculateGoalProgress(
      { ...weekdayGoal, period: 'quarter', periodStart: '2026-01-01', target: 200 },
      [{ date: '2026-02-10', value: 225 }],
      '2026-02-11'
    )

    expect(progress.status).toBe('completed')
    expect(progress.remaining).toBe(0)
    expect(progress.requiredDailyPace).toBe(0)
    expect(progress.progressPercent).toBe(125)
  })

  it('keeps a missing observation distinct from zero progress', () => {
    const progress = calculateGoalProgress(
      { ...weekdayGoal, periodStart: '2026-10-01', baseline: 20, target: 40 },
      [],
      '2026-10-15'
    )

    expect(progress.hasObservation).toBe(false)
    expect(progress.actual).toBe(20)
    expect(progress.status).toBe('no-data')
    expect(progress.projection).toBe(20)
  })

  it('returns no daily pace when no weekdays remain in the quarter', () => {
    const progress = calculateGoalProgress(
      { ...weekdayGoal, period: 'quarter', periodStart: '2026-10-01', target: 1000 },
      [{ date: '2026-12-30', value: 800 }],
      '2026-12-31'
    )

    expect(progress.periodEnd).toBe('2026-12-31')
    expect(progress.remainingDays).toBe(0)
    expect(progress.requiredDailyPace).toBeNull()
    expect(progress.remaining).toBe(200)
  })
})
