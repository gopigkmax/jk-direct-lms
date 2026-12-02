import { describe, expect, it } from 'vitest'
import { bucketOf, classCounts, dateProgress, matchesFilter, nextToCheck, parseClassFilter, scoreBands } from './class-view'

describe('class view', () => {
  it('puts each status in one bucket', () => {
    expect(bucketOf('submitted')).toBe('to_check')
    expect(bucketOf('late')).toBe('to_check')
    expect(bucketOf('done')).toBe('checked')
    expect(bucketOf('redo')).toBe('redo')
    expect(bucketOf('overdue')).toBe('not_yet')
    expect(bucketOf('upcoming')).toBe('not_yet')
  })

  it('counts buckets and filters', () => {
    const c = classCounts(['submitted', 'late', 'done', 'redo', 'open', 'overdue'])
    expect(c).toEqual({ all: 6, to_check: 2, checked: 1, redo: 1, not_yet: 2 })
    expect(matchesFilter('late', 'to_check')).toBe(true)
    expect(matchesFilter('done', 'to_check')).toBe(false)
    expect(matchesFilter('done', 'all')).toBe(true)
  })

  it('reads an unknown filter as all', () => {
    expect(parseClassFilter('to_check')).toBe('to_check')
    expect(parseClassFilter('nope')).toBe('all')
    expect(parseClassFilter(undefined)).toBe('all')
  })

  it('finds the next paper to check, wrapping round and skipping the current one', () => {
    const rows = [
      { id: 'a', status: 'submitted' as const },
      { id: 'b', status: 'done' as const },
      { id: 'c', status: 'late' as const },
    ]
    expect(nextToCheck(rows, null)?.id).toBe('a')
    expect(nextToCheck(rows, 'a')?.id).toBe('c')
    expect(nextToCheck(rows, 'c')?.id).toBe('a')
    expect(nextToCheck([{ id: 'a', status: 'submitted' as const }], 'a')).toBeNull()
    expect(nextToCheck(rows, 'zz')?.id).toBe('a')
  })

  it('bands scores by 20%', () => {
    expect(scoreBands([0, 19, 20, 55, 99, 100])).toEqual([2, 1, 1, 0, 2])
  })

  it('places today between opening and due day', () => {
    expect(dateProgress('2026-11-30', '2026-12-04', '2026-12-02')).toEqual({ fraction: 0.5, daysLeft: 2 })
    expect(dateProgress('2026-11-30', '2026-12-01', '2026-12-05')).toEqual({ fraction: 1, daysLeft: -4 })
    expect(dateProgress('2026-12-03', '2026-12-03', '2026-12-01').fraction).toBe(0)
  })
})
