import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { FilePdf, ImageSquare, ListChecks, Notebook, NotePencil, Sparkle } from '@phosphor-icons/react/dist/ssr'
import { StickerIcon } from '@/components/sticker-icon'
import { Board, Figure } from '@/components/app-shell/module-ui'
import { EmptyState, HeroChip, SideBlock } from '@/components/app-shell/detail-ui'
import { ListChecks as ListChecksIcon, Notebook as NotebookIcon, Trophy as TrophyIcon } from 'lucide-react'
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
const row = 'flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_0_0_1px_#e6e8f0,0_10px_28px_-22px_rgba(20,21,59,0.35)] transition hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_#d6d9e6,0_14px_28px_-18px_rgba(20,21,59,0.4)] sm:p-3.5'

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
  const tried = quizzes.filter((q) => q.best !== null)
  const avg = tried.length ? Math.round(tried.reduce((n, q) => n + (q.best ?? 0), 0) / tried.length) : null
  const upNext = staff ? null : quizzes.find((q) => q.best === null && q.published)
  const attempts = quizzes.reduce((n, q) => n + q.tries, 0)
  const side = (
    <>
      <SideBlock title={staff ? "This subject" : "My subject record"}>
        <div className="grid grid-cols-3 gap-1.5">
          <Figure value={notes.length} label="Notes" tone="green" />
          <Figure value={staff ? quizzes.filter((q) => q.published).length : `${tried.length}/${quizzes.length}`} label={staff ? "Live quizzes" : "Quizzes tried"} tone="blue" />
          <Figure value={staff ? attempts : avg !== null ? `${avg}%` : "—"} label={staff ? "Attempts" : "Average"} tone="amber" />
        </div>
        {!staff && quizzes.length > 0 && (
          <div className="mt-3">
            <div className="flex justify-between text-xs font-semibold text-[#5f6178]">
              <span>Quizzes done</span>
              <span>{Math.round((tried.length / quizzes.length) * 100)}%</span>
            </div>
            <span className="mt-1 block h-2 overflow-hidden rounded-full bg-[#EEF0F5]">
              <span className="block h-full rounded-full" style={{ width: `${(tried.length / quizzes.length) * 100}%`, background: look.hex }} />
            </span>
          </div>
        )}
      </SideBlock>
      {upNext && (
        <Link href={`/subjects/${key}/quizzes/${upNext.id}`} className="group flex items-center gap-3 rounded-2xl p-3 text-white transition hover:brightness-110" style={{ background: `linear-gradient(135deg, #14153b, ${look.hex})` }}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <ListChecks className="size-5" weight="fill" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-white/70 uppercase">Up next</span>
            <span className="block truncate text-sm font-extrabold">{upNext.title}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 transition group-hover:translate-x-0.5" aria-hidden />
        </Link>
      )}
      {notes.length > 0 && (
        <SideBlock title="Latest notes">
          <ul className="space-y-1">
            {notes.slice(0, 4).map((n) => (
              <li key={n.id}>
                <Link href={`/subjects/${key}/notes/${n.id}`} className="flex items-center gap-2.5 rounded-xl px-1 py-1.5 transition hover:bg-[#F7F8FC]">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: look.hex }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{n.title}</span>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{dateFmt.format(n.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </SideBlock>
      )}
    </>
  )

  return (
    <div>
      <SubjectHead
        subject={subject}
        back="/subjects"
        backLabel="Subjects"
        chips={
          <>
            <HeroChip icon={NotebookIcon}>{notes.length} {notes.length === 1 ? "note" : "notes"}</HeroChip>
            <HeroChip icon={ListChecksIcon}>{quizzes.length} {quizzes.length === 1 ? "quiz" : "quizzes"}</HeroChip>
            {!staff && tried.length > 0 && <HeroChip icon={TrophyIcon}>{tried.length} tried</HeroChip>}
          </>
        }
      >
        <SubjectTabs subjectKey={key} tab={tab} counts={{ notes: notes.length, quizzes: quizzes.length }} />
      </SubjectHead>
      <AgentNotes place="subject" id={key} label={subject.name} kindLabel="Subject" permission="subject:view" />
      <Board side={side}>

      {tab === 'notes' ? (
        <>
          {staff && (
            <div className="rounded-2xl bg-white p-4 shadow-[0_0_0_1px_#e6e8f0]">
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
            <div className="rounded-2xl bg-white p-4 shadow-[0_0_0_1px_#e6e8f0]">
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
      </Board>
    </div>
  )
}

function Empty({ icon, text }: { icon: React.ReactNode; text: string }) {
  return <EmptyState art={icon} title={text} className="bg-white" />
}
