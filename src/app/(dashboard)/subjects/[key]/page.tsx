import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { FilePdf, ImageSquare, ListChecks, Notebook, NotePencil, Sparkle } from '@phosphor-icons/react/dist/ssr'
import { StickerIcon } from '@/components/sticker-icon'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { SubjectHead, SubjectTabs } from '@/components/subjects/subject-head'
import { AddNotes, DeleteNote, NewQuizForm } from '@/components/subjects/subject-forms'
import { GenerateQuiz } from '@/components/subjects/quiz-generate'
import { GROUP_LOOK, GROUP_TONE } from '@/components/subjects/look'
import { subjectRepository } from '@/modules/subjects/infrastructure/prisma-subject-repository'
import { getPracticeQuizzes, getSubjectNotes, getSubjectQuizzes } from '@/modules/subjects/application/use-cases'
import { SubjectNotFoundError, findSubject } from '@/modules/subjects/domain/subjects'

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
const row = 'flex items-center gap-3 rounded-[18px] bg-white p-3 ring-1 ring-[#ece6d6] transition hover:ring-[#14153b]/25 sm:p-3.5'

/** One subject: its important notes and its quizzes, as two tabs. */
export default async function SubjectPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ tab?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'subject:view')) return <NotInYourRole what="subjects" />
  const { key } = await params
  const { tab: rawTab } = await searchParams
  const tab = rawTab === 'quizzes' ? 'quizzes' : 'notes'
  if (!findSubject(key)) throw new SubjectNotFoundError('subject')
  const staff = sessionCan(session, 'subject:manage')
  const who = { canManage: staff, appUserId: session.user?.id ?? null }
  const canPractice = !staff && sessionCan(session, 'subject:practice') && !!session.user?.id
  const [{ subject, notes }, { quizzes }, practice] = await Promise.all([
    getSubjectNotes(subjectRepository, key),
    getSubjectQuizzes(subjectRepository, key, who),
    canPractice && session.user?.id ? getPracticeQuizzes(subjectRepository, key, session.user.id, new Date()) : null,
  ])
  const look = GROUP_LOOK[subject.group]
  const noteChoices = notes.map((n) => ({ id: n.id, title: n.title }))

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <SubjectHead subject={subject} back="/subjects" backLabel="Subjects">
        <SubjectTabs subjectKey={key} tab={tab} counts={{ notes: notes.length, quizzes: quizzes.length }} />
      </SubjectHead>
      <AgentNotes place="subject" id={key} label={subject.name} kindLabel="Subject" permission="subject:view" />

      {tab === 'notes' ? (
        <>
          {staff && (
            <div className="rounded-[20px] bg-white p-4 ring-1 ring-[#ece6d6]">
              <AddNotes subjectKey={key} />
            </div>
          )}
          {notes.length === 0 ? (
            <Empty icon={<StickerIcon icon={Notebook} tone={GROUP_TONE[subject.group]} className="size-12" />} text="Notes for this subject are on their way." />
          ) : (
            <ul className="space-y-2">
              {notes.map((n) => {
                const isPdf = n.contentType === 'application/pdf'
                const NoteIcon = n.body ? NotePencil : isPdf ? FilePdf : ImageSquare
                return (
                  <li key={n.id} className="flex items-center gap-1">
                    <Link href={`/subjects/${key}/notes/${n.id}`} className={cn(row, 'min-w-0 flex-1')}>
                      <StickerIcon icon={NoteIcon} tone={GROUP_TONE[subject.group]} className="size-10" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold">{n.title}</span>
                        <span className="block text-xs text-muted-foreground">
                          {n.body ? 'Notes' : isPdf ? `PDF · ${n.pageCount} ${n.pageCount === 1 ? 'page' : 'pages'}` : 'Photo'} · {dateFmt.format(n.createdAt)}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                    {staff && <DeleteNote noteId={n.id} />}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      ) : (
        <>
          {staff && (
            <div className="rounded-[20px] bg-white p-4 ring-1 ring-[#ece6d6]">
              <NewQuizForm subjectKey={key} />
            </div>
          )}
          {staff && <GenerateQuiz mode="draft" subjectKey={key} notes={noteChoices} />}
          {quizzes.length === 0 ? (
            <Empty icon={<StickerIcon icon={ListChecks} tone={GROUP_TONE[subject.group]} className="size-12" />} text="Quizzes for this subject are on their way." />
          ) : (
            <ul className="space-y-2">
              {quizzes.map((q, i) => (
                <li key={q.id}>
                  <Link href={`/subjects/${key}/quizzes/${q.id}`} className={row}>
                    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold text-white', look.solid)}>{quizzes.length - i}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[15px] font-bold">{q.title}</span>
                        {!q.published && <span className="shrink-0 rounded-full bg-[#f2b705]/30 px-1.5 text-[10px] font-bold text-[#6b4f00] uppercase">draft</span>}
                        {staff && q.generated && <span className="shrink-0 rounded-full bg-[#14153b]/10 px-1.5 text-[10px] font-bold text-[#14153b] uppercase">AI</span>}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {q.questionCount} questions
                        {staff ? ` · ${q.tries} attempts` : q.tries ? ` · ${q.tries} ${q.tries === 1 ? 'try' : 'tries'}` : ''}
                      </span>
                    </span>
                    {q.best !== null ? (
                      <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold', q.best >= 70 ? 'bg-emerald-100 text-emerald-800' : q.best >= 40 ? 'bg-[#fff2d4] text-[#7a5a00]' : 'bg-red-100 text-red-700')}>
                        {staff ? `avg ${q.best}%` : `${q.best}%`}
                      </span>
                    ) : (
                      !staff && <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', look.soft, look.text)}>Start</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {practice && (
            <section className="space-y-2 pt-2">
              <h2 className="px-1 text-[11px] font-extrabold tracking-[0.14em] text-muted-foreground uppercase">My practice</h2>
              <GenerateQuiz mode="practice" subjectKey={key} notes={noteChoices} leftToday={practice.leftToday} />
              {practice.quizzes.length > 0 && (
                <ul className="space-y-2">
                  {practice.quizzes.map((q) => (
                    <li key={q.id}>
                      <Link href={`/subjects/${key}/quizzes/${q.id}`} className={row}>
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#14153b] text-[#f2b705]">
                          <Sparkle className="size-5" weight="fill" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-bold">{q.title}</span>
                          <span className="block text-xs text-muted-foreground">
                            {q.questionCount} questions{q.tries ? ` · ${q.tries} ${q.tries === 1 ? 'try' : 'tries'}` : ''}
                          </span>
                        </span>
                        {q.best !== null ? (
                          <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold', q.best >= 70 ? 'bg-emerald-100 text-emerald-800' : q.best >= 40 ? 'bg-[#fff2d4] text-[#7a5a00]' : 'bg-red-100 text-red-700')}>{q.best}%</span>
                        ) : (
                          <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', look.soft, look.text)}>Start</span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  )
}

function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center rounded-[22px] border-2 border-dashed border-[#e4dcc6] bg-white/60 px-6 py-10 text-center">
      {icon}
      <p className="mt-3 text-sm font-semibold text-muted-foreground">{text}</p>
    </div>
  )
}
