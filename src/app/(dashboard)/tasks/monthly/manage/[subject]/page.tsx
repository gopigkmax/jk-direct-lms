import Link from 'next/link'
import { after } from 'next/server'
import { notFound } from 'next/navigation'
import { FileText } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { CourseHeader } from '@/components/advanced-topics/course-header'
import { PreviewExam } from '@/components/advanced-topics/preview-exam'
import { box } from '@/components/advanced-topics/shared'
import { MonthlyExamManager } from '@/components/monthly-exams/exam-manager'
import { MaterialUploader, RemoveButton } from '@/components/monthly-exams/staff-forms'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'
import { TRANSLATED_SUBJECTS, mlOf, needsMalayalam } from '@/modules/tasks/application/translate-questions'
import { translateExamsInBackground } from '@/modules/tasks/infrastructure/background-translation'
import { getStaffMonthlyExam, listSubjectExams } from '@/modules/tasks/application/monthly-exam'
import { SUBJECT_NAME, isExamSubject, monthLabel, monthOf } from '@/modules/tasks/domain/monthly-exam'
import { dateInIst } from '@/modules/tasks/domain/task'
import { cn } from '@/lib/utils'

/** Tasks → a subject's Manage exam: its months, and the chosen month's question paper, settings, try and marks. */
export default async function ManageMonthlyExamPage({ params, searchParams }: { params: Promise<{ subject: string }>; searchParams: Promise<{ month?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:manage')) return <NotInYourRole what="exam setup" />
  const { subject } = await params
  if (!isExamSubject(subject)) notFound()
  const today = dateInIst(new Date())
  const { month } = await searchParams
  const exams = await listSubjectExams(monthlyExamRepository, subject, today)
  const chosen = exams.find((e) => e.month === month) ?? exams.find((e) => e.month === monthOf(today)) ?? exams[0]
  const { exam, materials, questions, results } = await getStaffMonthlyExam(monthlyExamRepository, chosen.id)
  // Anything still in one language is translated behind the page (current affairs only).
  const oneLanguage = TRANSLATED_SUBJECTS.includes(subject) && exam.closesOn >= today ? questions.filter(needsMalayalam).length : 0
  if (oneLanguage > 0) after(() => translateExamsInBackground(session.user?.id ?? null))
  const title = `${SUBJECT_NAME[subject]} · ${monthLabel(exam.month)}`

  return (
    <div>
      <CourseHeader
        back={{ href: '/tasks', label: 'Back to Tasks' }}
        title={title}
        facts={[
          { label: 'Questions', value: questions.length },
          { label: 'Minutes', value: exam.durationMinutes },
          { label: 'Students done', value: exam.attempts },
        ]}
      />
      <AgentNotes place="monthly-exam-setup" id={subject} label={`${SUBJECT_NAME[subject]} monthly exam`} kindLabel="Exam" permission="task:manage" />
      <nav aria-label="Months" className="mb-3 flex gap-2 overflow-x-auto pb-1 lg:mb-4">
        {exams.map((e) => (
          <Link
            key={e.id}
            href={`/tasks/monthly/manage/${subject}?month=${e.month}`}
            aria-current={e.id === exam.id ? 'page' : undefined}
            className={cn('inline-flex h-10 shrink-0 items-center rounded-full px-4 text-[13px] font-bold', e.id === exam.id ? 'bg-night text-on-night' : 'bg-surface shadow-soft')}
          >
            {monthLabel(e.month)}
          </Link>
        ))}
      </nav>
      <MonthlyExamManager
        key={`${exam.id}:${exam.opensOn}:${exam.closesOn}`}
        exam={{ id: exam.id, opensOn: exam.opensOn, closesOn: exam.closesOn, durationMinutes: exam.durationMinutes, published: exam.published }}
        locked={exam.starts > 0}
        oneLanguage={oneLanguage}
        questions={questions.map((q) => ({ id: q.id, text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation, mlNote: q.mlNote ?? null }))}
        preview={questions.length > 0 && <PreviewExam title={title} minutes={exam.durationMinutes} questions={questions.map((q) => ({ id: q.id, text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation, ml: mlOf(q) }))} />}
      >
        {results.length > 0 && (
          <section className={box}>
            <h2 className="mb-2 text-base font-extrabold">Marks</h2>
            <ol className="divide-y divide-border">
              {results.map((r, i) => (
                <li key={r.appUserId} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="w-6 shrink-0 font-bold text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-base font-bold">{r.name}</span>
                  <span className="shrink-0 text-lg font-extrabold tabular-nums">
                    {r.score}
                    <span className="text-xs font-semibold text-muted-foreground">/{r.total}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
        <section className={cn(box, 'space-y-3')}>
          <h2 className="text-base font-extrabold">Notes for students</h2>
          {materials.length > 0 && (
            <ul className="divide-y divide-border">
              {materials.map((m) => (
                <li key={m.id} className="flex items-center gap-2">
                  <a href={`/api/monthly-exams/materials/${m.id}`} target="_blank" rel="noopener" className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-sm font-semibold hover:underline">
                    <FileText className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="truncate">{m.title}</span>
                  </a>
                  <RemoveButton url={`/api/monthly-exams/materials/${m.id}`} what={`“${m.title}”`} />
                </li>
              ))}
            </ul>
          )}
          <MaterialUploader examId={exam.id} />
        </section>
      </MonthlyExamManager>
    </div>
  )
}
