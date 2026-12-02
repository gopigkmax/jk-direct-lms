import { notFound } from 'next/navigation'
import { Check, FileText } from 'lucide-react'
import { BackBar } from '@/components/smart-topics/back-bar'
import { cn } from '@/lib/utils'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { DayForm, DeleteQuestionButton, QuestionForm } from '@/components/smart-topics/manage-forms'
import { FileUploader } from '@/components/smart-topics/file-uploader'
import { RegenerateButton } from '@/components/smart-topics/regenerate-button'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { PROGRAMME_DAYS } from '@/modules/mentorship/domain/schedule'

/**
 * Edit one day: its handwritten notes, then its topic and key facts. The quick-check questions the AI wrote
 * are tucked in a collapsed section. Back goes where the director came from: Configure's 90-day sheet
 * (`?from=configure`), or else the day itself.
 */
export default async function EditDayPage({ params, searchParams }: { params: Promise<{ id: string; n: string }>; searchParams: Promise<{ from?: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'smart-topic:manage')) return <NotInYourRole what="managing Smart Topics" />
  const { id, n } = await params
  const dayNumber = Number(n)
  const fromConfigure = (await searchParams).from === 'configure'
  if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > PROGRAMME_DAYS) notFound()
  const programme = await programmeRepository.findProgramme(id)
  if (!programme) notFound()
  const day = await programmeRepository.findDay(id, dayNumber)
  const [allFiles, questions] = day ? await Promise.all([programmeRepository.listFiles(day.id), programmeRepository.listDayQuestions(day.id)]) : [[], []]
  const files = allFiles.filter((f) => f.appUserId === null)
  const named = day && day.title && !/^Day \d+$/.test(day.title)

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div>
        <BackBar href={fromConfigure ? `/smart-topics/${id}/configure?tab=notes` : `/smart-topics/${id}/day/${dayNumber}`} label={fromConfigure ? 'The 90 days' : `Day ${dayNumber}`} />
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Edit day {dayNumber}</h1>
        {named && <p className="mt-1 text-muted-foreground">{day.title}</p>}
      </div>

      <section className="sticker p-5 sm:p-6">
        <h2 className="text-lg font-bold tracking-tight">
          Handwritten <span className="serif-i">notes</span>
        </h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">Students read these one page at a time, with their name on every page. They can&apos;t download them.</p>
        {files.length > 0 && (
          <ul className="mb-4 space-y-2">
            {files.map((f) => (
              <li key={f.id}>
                <a href={`/api/smart-topics/files/${f.id}`} target="_blank" rel="noreferrer" className="sticker-flat flex items-center gap-3 p-3 text-sm font-medium hover:bg-muted">
                  <FileText className="size-5 shrink-0 text-[#2757b8]" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{f.filename}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{f.pageCount} {f.pageCount === 1 ? 'page' : 'pages'}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-3">
          <FileUploader as="teacher" programmeId={id} dayNumber={dayNumber} label={files.length ? 'Add more notes' : 'Upload handwritten notes'} />
          {files.length > 0 && <RegenerateButton programmeId={id} dayNumber={dayNumber} hasContent={Boolean(day?.aiGeneratedAt)} />}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold tracking-tight">
          Topic <span className="serif-i">and key facts</span>
        </h2>
        <DayForm
          key={`${dayNumber}-${day?.updatedAt?.getTime() ?? 0}`}
          programmeId={id}
          dayNumber={dayNumber}
          initial={{ title: day?.title ?? '', titleMl: day?.titleMl ?? '', notes: day?.notes ?? '', keyFacts: (day?.keyFacts ?? []).join('\n') }}
        />
      </section>

      <section>
        <h2 className="mb-1 text-lg font-bold tracking-tight">
          Quick <span className="serif-i">check</span> <span className="text-sm font-normal text-muted-foreground">· {questions.length} {questions.length === 1 ? 'question' : 'questions'}</span>
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">
          When a student presses Save, 5 of these appear at random (all of them if there are fewer). They need 3 right to save the day. Type them here, or let the AI write them from your notes once its key is set.
        </p>
        {questions.length > 0 && (
          <ol className="mb-4 space-y-3">
            {questions.map((q, i) => (
              <li key={q.id} className="sticker-flat p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold">
                    <span className="mr-2 text-[#2757b8]">Q{i + 1}.</span>
                    {q.text}
                  </p>
                  <DeleteQuestionButton programmeId={id} questionId={q.id} />
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {q.options.map((o, oi) => (
                    <li key={oi} className={cn('flex items-center gap-2 rounded-lg px-2 py-1', oi === q.correctIndex && 'bg-emerald-50 font-medium text-emerald-950')}>
                      {oi === q.correctIndex ? <Check className="size-4 shrink-0" aria-label="Correct" /> : <span className="size-4 shrink-0" />}
                      {o}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
        <QuestionForm url={`/api/smart-topics/programmes/${id}/days/${dayNumber}/questions`} explainHint="Why it's right (shown after the student answers)" />
      </section>
    </div>
  )
}
