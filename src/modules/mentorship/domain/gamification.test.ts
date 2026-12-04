import { describe, expect, it } from 'vitest'
import {
  cleanActiveSeconds,
  dayPoints,
  dayRanks,
  formatStudyTime,
  hasPassed,
  hasStreakFire,
  medalForRank,
  leaderboard,
  levelFor,
  medalFor,
  notesOpen,
  passMark,
  racesForSpeed,
  RIGHT_POINTS,
  speedBonusForRank,
  speedBonuses,
  speedKey,
  streakBadges,
  streakOf,
  tickIncrement,
  totalPoints,
  weeklyPoints,
} from './gamification'

describe('gamification', () => {
  it('needs 3 of 5 to pass', () => {
    expect(passMark(5)).toBe(3)
    expect(hasPassed(2, 5)).toBe(false)
    expect(hasPassed(3, 5)).toBe(true)
    expect(passMark(3)).toBe(2)
    expect(passMark(1)).toBe(1)
    expect(hasPassed(0, 0)).toBe(false)
  })

  it('counts a streak of consecutive passing days', () => {
    const d = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-11-23']
    expect(streakOf(d, '2026-11-23')).toBe(4)
    expect(streakOf(d, '2026-11-24')).toBe(4)
    expect(streakOf(d, '2026-11-25')).toBe(0)
    expect(streakOf(['2026-11-20', '2026-11-22'], '2026-11-22')).toBe(1)
    expect(streakOf([], '2026-11-22')).toBe(0)
  })

  it('gives medals and a speed bonus only to the three quickest, never more than one right answer', () => {
    expect([1, 2, 3, 4, 5].map(speedBonusForRank)).toEqual([3, 2, 1, 0, 0])
    expect(speedBonusForRank(1)).toBeLessThanOrEqual(RIGHT_POINTS)
    expect([1, 2, 3, 4].map(medalForRank)).toEqual(['gold', 'silver', 'bronze', null])
    expect(speedBonusForRank(null)).toBe(0)
    expect(medalForRank(null)).toBeNull()
  })

  it('scores a saved day: 10, +3 a right answer, −1 a wrong one, + the speed bonus', () => {
    expect(dayPoints(5, 0, 10)).toBe(35)
    expect(dayPoints(3, 2, 0)).toBe(17)
  })

  it('shows the streak fire from 5 days in a row', () => {
    expect(hasStreakFire(4)).toBe(false)
    expect(hasStreakFire(5)).toBe(true)
  })

  it('ranks each day by active reading time, ties sharing a rank, untimed passes excluded', () => {
    const times = [
      { appUserId: 'a', dayNumber: 1, studySeconds: 400 },
      { appUserId: 'b', dayNumber: 1, studySeconds: 300 },
      { appUserId: 'c', dayNumber: 1, studySeconds: 300 },
      { appUserId: 'd', dayNumber: 1, studySeconds: null },
      { appUserId: 'a', dayNumber: 2, studySeconds: 900 },
    ]
    const ranks = dayRanks(times)
    expect(ranks.get(speedKey(1, 'b'))).toBe(1)
    expect(ranks.get(speedKey(1, 'c'))).toBe(1)
    expect(ranks.get(speedKey(1, 'a'))).toBe(3)
    expect(ranks.has(speedKey(1, 'd'))).toBe(false)
    expect(ranks.get(speedKey(2, 'a'))).toBe(1) // alone on day 2
    expect(speedBonuses(times).get(speedKey(1, 'a'))).toBe(1)
  })

  it('races only full scores for the speed medals', () => {
    expect(racesForSpeed({ score: 5, total: 5 })).toBe(true)
    expect(racesForSpeed({ score: 4, total: 5 })).toBe(false)
    expect(racesForSpeed({ score: 0, total: 0 })).toBe(false)
    expect(racesForSpeed({})).toBe(true) // no score known: the time counts as before
    const ranks = dayRanks([
      { appUserId: 'rusher', dayNumber: 1, studySeconds: 60, score: 3, total: 5 },
      { appUserId: 'reader', dayNumber: 1, studySeconds: 600, score: 5, total: 5 },
    ])
    expect(ranks.has(speedKey(1, 'rusher'))).toBe(false)
    expect(ranks.get(speedKey(1, 'reader'))).toBe(1)
  })

  it('trusts only sane active times, and limits what a heartbeat can add', () => {
    expect(cleanActiveSeconds(null)).toBeNull()
    expect(cleanActiveSeconds(0)).toBeNull()
    expect(cleanActiveSeconds(5)).toBe(30) // clamped up
    expect(cleanActiveSeconds(420)).toBe(420)
    expect(cleanActiveSeconds(99_999)).toBe(7200)
    expect(tickIncrement(10, null)).toBe(10)
    expect(tickIncrement(500, null)).toBe(20) // never more than 20 s per beat
    expect(tickIncrement(20, 4_000)).toBe(4) // can't claim more than really elapsed
    expect(tickIncrement(-3, 10_000)).toBe(0)
  })

  it('scores the last 7 days: finished days (with their speed bonus) plus shared notes', () => {
    const passes = [
      { passedOn: '2026-11-23', score: 5, total: 5, speedBonus: 10 }, // 35
      { passedOn: '2026-11-17', score: 3, total: 5, speedBonus: 0 }, // 17, exactly 6 days back
      { passedOn: '2026-11-16', score: 4, total: 5, speedBonus: 7 }, // 7 days back: out
      { passedOn: null, score: 2, total: 5, speedBonus: 0 },
    ]
    const uploads = [{ on: '2026-11-22' }, { on: '2026-11-10' }] // one inside the window: +5
    expect(weeklyPoints(passes, uploads, '2026-11-23')).toBe(35 + 17 + 5)
    expect(totalPoints(passes, uploads)).toBe(35 + 17 + dayPoints(4, 1, 7) + 10)
  })

  it('levels the player up and says how far the next one is', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, name: 'Rookie', next: 'Learner', toNext: 40, pct: 0 })
    expect(levelFor(80)).toMatchObject({ level: 2, name: 'Learner', toNext: 40, pct: 50 })
    expect(levelFor(5000)).toMatchObject({ name: 'Topper', next: null, pct: 100 })
  })

  it('formats study times', () => {
    expect([formatStudyTime(45), formatStudyTime(432), formatStudyTime(3600)]).toEqual(['45s', '7m 12s', '60m 00s'])
  })

  it('ranks with ties and shows the viewer when outside the top', () => {
    const rows = [
      { id: 'a', name: 'Anu', points: 50 },
      { id: 'b', name: 'Biju', points: 50 },
      { id: 'c', name: 'Chitra', points: 30 },
      { id: 'd', name: 'Dev', points: 10 },
    ]
    const lb = leaderboard(rows, 'd', 2)
    expect(lb.top.map((r) => [r.name, r.rank])).toEqual([['Anu', 1], ['Biju', 1]])
    expect(lb.me).toMatchObject({ name: 'Dev', rank: 4 })
    expect(leaderboard(rows, 'a', 2).me).toBeNull()
  })

  it('names the rival above you and the gap to pass them', () => {
    const rows = [
      { id: 'a', name: 'Anu', points: 50 },
      { id: 'c', name: 'Chitra', points: 30 },
      { id: 'd', name: 'Dev', points: 10 },
    ]
    expect(leaderboard(rows, 'd', 5).rival).toEqual({ name: 'Chitra', gap: 21 })
    expect(leaderboard(rows, 'd', 5).mine).toMatchObject({ rank: 3 })
    expect(leaderboard(rows, 'a', 5).rival).toBeNull()
  })

  it('awards streak badges and points to the next', () => {
    expect(streakBadges(0)).toMatchObject({ earned: [], next: { days: 3, remaining: 3 } })
    expect(streakBadges(8).earned.map((b) => b.days)).toEqual([3, 7])
    expect(streakBadges(8).next).toMatchObject({ days: 14, remaining: 6 })
    expect(streakBadges(90).next).toBeNull()
  })

  it('gives medals by score', () => {
    expect([medalFor(95), medalFor(80), medalFor(79), medalFor(60), medalFor(59)]).toEqual(['gold', 'gold', 'silver', 'silver', 'bronze'])
  })

  it('keeps notes open through the 14-day grace after day 90', () => {
    expect(notesOpen(90)).toBe(true)
    expect(notesOpen(104)).toBe(true)
    expect(notesOpen(105)).toBe(false)
  })
})
