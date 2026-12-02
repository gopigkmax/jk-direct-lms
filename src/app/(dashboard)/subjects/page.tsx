import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { Board, Figure, ModuleHeader } from '@/components/app-shell/module-ui'
import { SubjectsBrowser } from '@/components/subjects/subjects-browser'
import { GROUP_LOOK } from '@/components/subjects/look'
import { cn } from '@/lib/utils'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { listSubjectCards } from '@/modules/subjects/application/use-cases'
import { SUBJECT_GROUPS } from '@/modules/subjects/domain/subjects'

/**
 * Subjects: the PSC syllabus as a library — every subject as a coloured pillar, grouped by area — and
 * a side panel with how far you have got (students) or how much is in each area (staff).
 */
export default async function SubjectsPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'subject:view')) return <NotInYourRole what="subjects" />
  const staff = sessionCan(session, 'subject:manage')
  const subjects = await listSubjectCards(subjectRepository, { canManage: staff, appUserId: session.user?.id ?? null })

  const notes = subjects.reduce((n, s) => n + s.notes, 0)
  const quizzes = subjects.reduce((n, s) => n + s.quizzes, 0)
  const taken = subjects.reduce((n, s) => n + s.taken, 0)
  const scored = subjects.filter((s) => s.bestAvg !== null)
  const avg = scored.length ? Math.round(scored.reduce((n, s) => n + (s.bestAvg ?? 0), 0) / scored.length) : null
  const areas = SUBJECT_GROUPS.map((g) => {
    const inArea = subjects.filter((s) => s.group === g)
    const q = inArea.reduce((n, s) => n + s.quizzes, 0)
    const t = inArea.reduce((n, s) => n + s.taken, 0)
    return { group: g, subjects: inArea.length, notes: inArea.reduce((n, s) => n + s.notes, 0), quizzes: q, taken: t }
  }).filter((a) => a.subjects > 0)

  const side = (
    <>
      <div>
        <p className="text-base font-extrabold">{staff ? 'In the library' : 'My study'}</p>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <Figure value={staff ? subjects.length : `${taken}/${quizzes}`} label={staff ? 'Subjects' : 'Quizzes'} tone="green" />
          <Figure value={notes} label="Notes" tone="slate" />
          <Figure value={staff ? quizzes : avg !== null ? `${avg}%` : '–'} label={staff ? 'Quizzes' : 'Avg. best'} tone="amber" />
        </div>
      </div>
      <div>
        <p className="mb-2 text-base font-extrabold">By area</p>
        <ul className="space-y-3">
          {areas.map((a) => {
            const pct = a.quizzes ? Math.round((a.taken / a.quizzes) * 100) : 0
            return (
              <li key={a.group}>
                <span className="flex items-center gap-2 text-sm">
                  <span className={cn('size-2.5 shrink-0 rounded-full', GROUP_LOOK[a.group].solid)} aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-bold">{a.group}</span>
                  <span className="text-xs font-semibold text-muted-foreground tabular-nums">{staff ? `${a.notes} notes · ${a.quizzes} quizzes` : `${a.taken}/${a.quizzes} quizzes`}</span>
                </span>
                {!staff && (
                  <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-[#EEF0F5]">
                    <span className={cn('block h-full rounded-full', GROUP_LOOK[a.group].solid)} style={{ width: `${pct}%` }} />
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )

  return (
    <div>
      <ModuleHeader href="/subjects" eyebrow="Subjects · PSC syllabus" title="Subjects" />
      <AgentNotes place="subjects" label="Subjects" permission="subject:view" />
      <Board side={side}>
        <SubjectsBrowser subjects={subjects} staff={staff} />
      </Board>
    </div>
  )
}
