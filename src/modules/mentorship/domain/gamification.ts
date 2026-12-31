/**
 * Daily-study rules: what a streak is, the ranking points, and how long the notes stay open. Pure, no I/O.
 */
import { PROGRAMME_DAYS, addDays } from './schedule'

/**
 * Consecutive days with a passed check, counted back from today. A streak that
 * reached yesterday is still alive (today isn't over); a gap of a full day ends it.
 */
export function streakOf(passedDates: readonly string[], today: string): number {
  const days = new Set(passedDates)
  let cursor = days.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (days.has(cursor)) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

// ── points ──────────────────────────────────────────────────────────────────

/**
 * Speed medals: among the students who saved a day with EVERY answer right, the three who did it in the
 * least time (active time from opening the notes to passing the quick check; it stops whenever the screen
 * is not in front) get gold, silver and bronze, worth these bonus points. Nobody else gets a speed bonus.
 * The bonus is never worth more than one right answer, so reading carefully always beats rushing.
 */
export const SPEED_BONUS_BY_RANK = [3, 2, 1] as const
export type Medal = 'gold' | 'silver' | 'bronze'
const MEDALS: readonly Medal[] = ['gold', 'silver', 'bronze']

/** The speed medal for a day rank (1 = quickest), or null outside the top three. */
export function medalForRank(rank: number | null): Medal | null {
  return rank !== null && rank >= 1 ? (MEDALS[rank - 1] ?? null) : null
}

/** A streak shows a fire next to the student's name once it reaches this many days in a row. */
export const STREAK_FIRE_DAYS = 5

export function hasStreakFire(streak: number): boolean {
  return streak >= STREAK_FIRE_DAYS
}

/** Study times are capped here: nobody studies one topic for more than 2 hours of active reading. */
export const MAX_STUDY_SECONDS = 2 * 60 * 60
/** A pass faster than this is not counted for speed (nobody reads the notes in 30 seconds). */
export const MIN_STUDY_SECONDS = 30

export const PASS_POINTS = 10
/** Each right answer in the quick check that saved the day. */
export const RIGHT_POINTS = 3
/** Taken off for each wrong (or empty) answer in it. */
export const WRONG_PENALTY = 1
/** Points for sharing your own handwritten notes on a day (once per day). */
export const UPLOAD_POINTS = 5

export function speedBonusForRank(rank: number | null): number {
  if (rank === null || rank < 1) return 0
  return SPEED_BONUS_BY_RANK[rank - 1] ?? 0
}

/** What saving one day is worth: 10 + 3 a right answer − 1 a wrong one + the speed medal bonus. Never below 0. */
export function dayPoints(correct: number, wrong: number, speedBonus: number): number {
  return Math.max(0, PASS_POINTS + RIGHT_POINTS * correct - WRONG_PENALTY * Math.max(0, wrong) + speedBonus)
}

/** A measured active reading time, kept within the range we trust; null when nothing was timed. */
export function cleanActiveSeconds(active: number | null): number | null {
  if (active === null || active <= 0) return null
  return Math.min(Math.max(Math.round(active), MIN_STUDY_SECONDS), MAX_STUDY_SECONDS)
}

/** Most seconds one heartbeat may add, and the share of real elapsed time it may claim (cheating guard). */
export const MAX_TICK_SECONDS = 20

/** How much active time a heartbeat is allowed to add: never more than was really asked, or really elapsed. */
export function tickIncrement(requested: number, elapsedSinceLastMs: number | null): number {
  const asked = Math.min(MAX_TICK_SECONDS, Math.max(0, Math.round(requested)))
  if (elapsedSinceLastMs === null) return asked
  return Math.min(asked, Math.max(0, Math.round(elapsedSinceLastMs / 1000)))
}

export interface DayTime {
  appUserId: string
  dayNumber: number
  /** Active reading seconds to the first pass (null if never timed). */
  studySeconds: number | null
  /** The score that saved the day. Only a full score races for the speed medals; left out, the time counts. */
  score?: number
  total?: number
}

/** May this pass race for a speed medal? Only a day saved with every answer right. */
export function racesForSpeed(t: { score?: number; total?: number }): boolean {
  return t.score === undefined || t.total === undefined || (t.total > 0 && t.score >= t.total)
}

/** One day's quickest full-mark passes, fastest first. */
export function fastestOn<T extends { appUserId: string; name: string; dayNumber: number; studySeconds: number | null; score?: number; total?: number }>(passes: T[], dayNumber: number, limit: number): { appUserId: string; name: string; seconds: number }[] {
  return passes
    .flatMap((p) => (p.dayNumber === dayNumber && p.studySeconds !== null && racesForSpeed(p) ? [{ appUserId: p.appUserId, name: p.name, seconds: p.studySeconds }] : []))
    .sort((a, b) => a.seconds - b.seconds)
    .slice(0, limit)
}

const key = (dayNumber: number, appUserId: string) => `${dayNumber}:${appUserId}`

/** Each student's rank on each day by reading time (1 = quickest); ties share a rank. Keyed `day:student`. */
export function dayRanks(times: readonly DayTime[]): Map<string, number> {
  const ranks = new Map<string, number>()
  const byDay = new Map<number, DayTime[]>()
  for (const t of times) {
    if (t.studySeconds === null || !racesForSpeed(t)) continue
    byDay.set(t.dayNumber, [...(byDay.get(t.dayNumber) ?? []), t])
  }
  for (const [day, list] of byDay) {
    const sorted = [...list].sort((x, y) => (x.studySeconds as number) - (y.studySeconds as number))
    sorted.forEach((t, i) => {
      const tied = i > 0 && sorted[i - 1].studySeconds === t.studySeconds
      ranks.set(key(day, t.appUserId), tied ? (ranks.get(key(day, sorted[i - 1].appUserId)) as number) : i + 1)
    })
  }
  return ranks
}

/** The speed bonus each student earned on each day, from their rank among the batch. Keyed `day:student`. */
export function speedBonuses(times: readonly DayTime[]): Map<string, number> {
  return new Map([...dayRanks(times)].map(([k, rank]) => [k, speedBonusForRank(rank)]))
}

export const speedKey = key

export interface PassPoints {
  passedOn: string | null
  /** Right answers in the check that saved the day, out of `total`. */
  score: number
  total: number
  /** The bonus for this day's speed rank (see speedBonuses). */
  speedBonus: number
}

const passPoints = (p: PassPoints) => dayPoints(p.score, p.total - p.score, p.speedBonus)

/** Points for everything in the last 7 days (today and the 6 before): finished days + shared notes. */
export function weeklyPoints(passes: readonly PassPoints[], uploads: readonly { on: string }[], today: string): number {
  const since = addDays(today, -6)
  const inWeek = (d: string | null) => Boolean(d && d >= since && d <= today)
  const fromDays = passes.reduce((sum, p) => (inWeek(p.passedOn) ? sum + passPoints(p) : sum), 0)
  return fromDays + uploads.filter((u) => inWeek(u.on)).length * UPLOAD_POINTS
}

/** Points over the whole programme: every saved day + shared notes. The leaderboards and the player level. */
export function totalPoints(passes: readonly PassPoints[], uploads: readonly unknown[]): number {
  return passes.reduce((sum, p) => (p.passedOn ? sum + passPoints(p) : sum), 0) + uploads.length * UPLOAD_POINTS
}

/** Player levels, from a first-day Rookie to a 90-day Topper. */
export const LEVELS = [
  { at: 0, name: 'Rookie' },
  { at: 40, name: 'Learner' },
  { at: 120, name: 'Scholar' },
  { at: 260, name: 'Achiever' },
  { at: 450, name: 'Ranker' },
  { at: 700, name: 'Champion' },
  { at: 1000, name: 'Topper' },
] as const

export function levelFor(points: number) {
  let i = 0
  LEVELS.forEach((l, k) => {
    if (points >= l.at) i = k
  })
  const next = LEVELS[i + 1] ?? null
  const span = next ? next.at - LEVELS[i].at : 1
  return {
    level: i + 1,
    name: LEVELS[i].name,
    next: next?.name ?? null,
    toNext: next ? next.at - points : 0,
    pct: next ? Math.round(((points - LEVELS[i].at) / span) * 100) : 100,
  }
}

/** "7m 12s", "45s". */
export function formatStudyTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`
}

export interface RankRow {
  id: string
  name: string
  points: number
  /** Days in a row with a saved day (a fire shows from STREAK_FIRE_DAYS). */
  streak?: number
}

export type RankMove = 'up' | 'down' | null

/** Which way a rank went: a smaller number is higher up. Null when unchanged or there was no rank before. */
export function rankMove(rank: number, before: number | null | undefined): RankMove {
  if (before === null || before === undefined || before === rank) return null
  return rank < before ? 'up' : 'down'
}

/** Sorted by points; ties share a rank. Returns the top `limit` plus the viewer's own row. */
export function leaderboard(rows: readonly RankRow[], meId: string, limit = 5) {
  const sorted = [...rows].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
  const ranked = sorted.map((r, i) => ({ ...r, rank: i > 0 && sorted[i - 1].points === r.points ? 0 : i + 1 }))
  // Fill tied ranks from the row above.
  for (let i = 1; i < ranked.length; i += 1) if (ranked[i].rank === 0) ranked[i].rank = ranked[i - 1].rank
  const top = ranked.slice(0, limit)
  const me = ranked.find((r) => r.id === meId) ?? null
  const above = me ? (ranked.filter((r) => r.points > me.points).at(-1) ?? null) : null
  return {
    top,
    /** The viewer's row, only when they are NOT already in the top list. */
    me: me && !top.some((t) => t.id === me.id) ? me : null,
    /** The viewer's row always (rank + points), for the "you are #3" line. */
    mine: me,
    /** The next person above them, and how many points to pass them. */
    rival: me && above ? { name: above.name, gap: above.points - me.points + 1 } : null,
    total: ranked.length,
  }
}

/** Streak badges, from a 3-day spark to a 90-day legend. */
export const STREAK_BADGES = [
  { days: 3, label: 'Spark' },
  { days: 7, label: 'On fire' },
  { days: 14, label: 'Unstoppable' },
  { days: 30, label: 'Habit' },
  { days: 60, label: 'Relentless' },
  { days: 90, label: 'Legend' },
] as const

/** Badges earned at this streak, and the next one to chase. */
export function streakBadges(streak: number) {
  const earned = STREAK_BADGES.filter((b) => streak >= b.days)
  const next = STREAK_BADGES.find((b) => streak < b.days) ?? null
  return { earned, next: next ? { ...next, remaining: next.days - streak } : null }
}

/** A medal for an exam score: gold from 80%, silver from 60%, bronze below. */
export function medalFor(percent: number): 'gold' | 'silver' | 'bronze' {
  return percent >= 80 ? 'gold' : percent >= 60 ? 'silver' : 'bronze'
}

/** Days after day 90 that the notes stay open (to revise for the final exam). */
export const NOTES_GRACE_DAYS = 14

/** Notes open from their day until the programme (plus grace) is over. */
export function notesOpen(currentDay: number): boolean {
  return currentDay <= PROGRAMME_DAYS + NOTES_GRACE_DAYS
}
