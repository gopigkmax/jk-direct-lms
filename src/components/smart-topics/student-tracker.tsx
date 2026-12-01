import { Check, ChevronDown, NotebookPen } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { StudentTrack } from '@/modules/mentorship/application/use-cases'
import { formatStudyTime } from '@/modules/mentorship/domain/gamification'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'
import { RemoveStudentButton } from './programme-settings'

/**
 * Per-student, per-day tracking for the director. Each student is one row with how many of the 90 days they have
 * finished; open it to see a day-by-day sheet: finished or not, score, time and whether they saved their own notes.
 */
export function StudentTracker({ programmeId, tracks }: { programmeId: string; tracks: StudentTrack[] }) {
  if (tracks.length === 0) return <p className="st-glass px-5 py-6 text-sm text-muted-foreground">No students on this session yet. Add one above and their days will show up here.</p>
  return (
    <ul className="space-y-3">
      {tracks.map((t) => {
        const done = new Map(t.done.map((d) => [d.dayNumber, d]))
        const notes = new Set(t.notesDays)
        const reached = Math.max(0, Math.min(t.currentDay, PROGRAMME_DAYS))
        const timed = t.done.filter((d) => d.studySeconds !== null)
        const avg = timed.length ? Math.round(timed.reduce((n, d) => n + (d.studySeconds as number), 0) / timed.length) : null
        const behind = Math.max(0, reached - t.done.length)
        const days = Array.from({ length: reached }, (_, i) => reached - i) // newest first
        return (
          <li key={t.enrolmentId} className="st-glass">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-4 px-5 py-4 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{t.name}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t.notesDays.length} with notes{avg !== null ? ` · avg ${formatStudyTime(avg)}` : ''}
                    {behind > 0 ? ` · ${behind} behind` : ''}
                  </span>
                </span>
                <span className="hidden h-2 w-28 overflow-hidden rounded-full bg-muted sm:block" aria-hidden>
                  <span className="block h-full rounded-full bg-[#2757b8]" style={{ width: `${(t.done.length / PROGRAMME_DAYS) * 100}%` }} />
                </span>
                <span className="st-num text-sm font-bold">
                  {t.done.length}
                  <span className="font-medium text-muted-foreground"> / {PROGRAMME_DAYS}</span>
                </span>
                <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
              </summary>

              <div className="border-t border-border px-5 pt-3 pb-4">
                {days.length === 0 ? (
                  <p className="py-2 text-sm text-muted-foreground">Their first day has not started yet.</p>
                ) : (
                  <ol className="divide-y divide-border">
                    {days.map((n) => {
                      const d = done.get(n)
                      return (
                        <li key={n} className="flex items-center gap-4 py-2.5 text-sm">
                          <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold', d ? 'bg-foreground text-background' : 'border border-border text-muted-foreground')}>
                            {d ? <Check className="size-4" aria-label="Finished" /> : <span className="st-num">{n}</span>}
                          </span>
                          <span className="min-w-0 flex-1">
                            Day {n}
                            <span className="ml-2 text-xs text-muted-foreground">{d ? 'finished' : 'not finished'}</span>
                          </span>
                          {d && (
                            <span className="st-num text-xs font-semibold text-foreground/80">
                              {d.score} right{d.studySeconds !== null ? ` · ${formatStudyTime(d.studySeconds)}` : ''}
                            </span>
                          )}
                          <span className={cn('shrink-0', notes.has(n) ? 'text-[#2757b8]' : 'text-foreground/20')} title={notes.has(n) ? 'Saved their own notes' : 'No notes of their own'}>
                            <NotebookPen className="size-4" aria-hidden />
                          </span>
                        </li>
                      )
                    })}
                  </ol>
                )}
                <div className="mt-3 flex justify-end">
                  <RemoveStudentButton programmeId={programmeId} enrolmentId={t.enrolmentId} name={t.name} />
                </div>
              </div>
            </details>
          </li>
        )
      })}
    </ul>
  )
}
