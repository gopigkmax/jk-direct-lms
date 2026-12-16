import { ChevronDown, ClipboardCheck, Target, Users } from 'lucide-react'
import { EmptyState } from '@/components/app-shell/detail-ui'
import { durationLabel, percentOf, type StudentResult } from '@/modules/crash-course/domain/crash-course'
import { dateInIst, shortDate } from '@/modules/tasks/domain/task'

/** Staff: how many students sat, and each one's topics, marks, accuracy and time. Tap a name for the topics. */
export function StudentResults({ students, topics }: { students: StudentResult[]; topics: number }) {
  const handedIn = students.reduce((n, s) => n + s.topics.length, 0)
  const average = students.length ? Math.round(students.reduce((n, s) => n + s.percent, 0) / students.length) : 0
  const boxes = [
    { label: 'Students attended', value: students.length, icon: Users },
    { label: 'Exams handed in', value: handedIn, icon: ClipboardCheck },
    { label: 'Average marks', value: `${average}%`, icon: Target },
  ]
  const columns = 'grid grid-cols-[minmax(0,1fr)_4rem_4rem_1.25rem] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem_6rem_1.25rem]'

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-3 gap-3">
        {boxes.map((b) => (
          <div key={b.label} className="rounded-3xl bg-surface p-4 shadow-soft max-sm:p-3">
            <b.icon className="size-5 text-[#1b3380]" aria-hidden />
            <dd className="mt-2 text-3xl leading-none font-extrabold tracking-tight tabular-nums max-sm:text-2xl">{b.value}</dd>
            <dt className="mt-1 text-xs font-bold text-muted-foreground">{b.label}</dt>
          </div>
        ))}
      </dl>

      {students.length === 0 ? (
        <EmptyState
          className="bg-surface"
          art={
            <span className="flex size-12 items-center justify-center rounded-2xl bg-[#1e3a8a] text-white">
              <Users className="size-6" aria-hidden />
            </span>
          }
          title="No student has handed in an exam yet"
        />
      ) : (
        <div className="overflow-hidden rounded-3xl bg-surface shadow-soft">
          <div className={`${columns} bg-night px-4 py-2.5 text-xs font-bold text-on-night`}>
            <span>Student</span>
            <span className="text-right">Topics</span>
            <span className="text-right">Marks</span>
            <span className="text-right max-sm:hidden">Accuracy</span>
            <span className="text-right max-sm:hidden">Time</span>
            <span />
          </div>
          <ul className="divide-y divide-border">
            {students.map((s) => (
              <li key={s.appUserId}>
                <details className="group">
                  <summary className={`${columns} cursor-pointer list-none px-4 py-3 text-sm tabular-nums [&::-webkit-details-marker]:hidden`}>
                    <span className="truncate font-bold">{s.name}</span>
                    <span className="text-right font-semibold">
                      {s.topics.length}/{Math.max(topics, s.topics.length)}
                    </span>
                    <span className="text-right font-semibold">{s.percent}%</span>
                    <span className="text-right font-semibold max-sm:hidden">{s.accuracy}%</span>
                    <span className="text-right font-semibold max-sm:hidden">{durationLabel(s.seconds)}</span>
                    <ChevronDown className="size-4 transition group-open:rotate-180" aria-hidden />
                  </summary>
                  <ul className="space-y-1.5 bg-[#f4f6fb] px-4 py-3">
                    {s.topics.map((t) => (
                      <li key={t.topicId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-2xl bg-surface px-3 py-2 text-xs">
                        <span className="text-sm font-bold">{t.topic}</span>
                        <span className="flex flex-wrap gap-x-3 gap-y-0.5 font-semibold text-muted-foreground tabular-nums">
                          <span className="text-fg">
                            {t.score}/{t.total} marks
                          </span>
                          <span>{percentOf(t.correct, t.correct + t.wrong)}% accuracy</span>
                          <span>
                            {t.correct} right · {t.wrong} wrong
                          </span>
                          {t.seconds !== null && <span>{durationLabel(t.seconds)}</span>}
                          <span>{shortDate(dateInIst(t.at))}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
