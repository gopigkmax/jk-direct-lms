import { bandFor, type ConsistencyMark, type PerformanceBand } from '@/modules/mentorship/domain/analysis'
import type { StudentAnalysis } from '@/modules/mentorship/application/use-cases'
import { BAND_LOOK } from './band-look'

/** One cell of a student sheet: what it shows, what it sorts by, and a colour when it rates something. */
export interface SheetCell {
  text: string
  sort: number
  tone?: string
}

export interface SheetColumn {
  key: string
  label: string
}

export interface SheetRow {
  id: string
  name: string
  band: PerformanceBand | null
  href: string
  cells: Record<string, SheetCell>
  recent: ConsistencyMark[]
}

const NONE: SheetCell = { text: '–', sort: -1 }
export const count = (n: number): SheetCell => ({ text: String(n), sort: n })
/** A percentage, coloured by the band it falls in. */
export const share = (pct: number | null | undefined): SheetCell => (pct == null ? NONE : { text: `${Math.round(pct)}%`, sort: pct, tone: BAND_LOOK[bandFor(pct)].colour })

/** The Smart Topics figures of one student, as cells. */
export function smartCells(s: StudentAnalysis): Record<string, SheetCell> {
  const a = s.analysis
  return {
    score: a.score === null ? NONE : { text: String(a.score), sort: a.score, tone: BAND_LOOK[bandFor(a.score)].colour },
    days: { text: `${a.attended}/${a.elapsed}`, sort: a.attended },
    attendance: share(a.attendancePct),
    checks: share(a.quickCheckPct),
    exams: share(a.examPct),
    points: count(s.standing?.points ?? 0),
    streak: count(s.standing?.streak ?? 0),
  }
}
