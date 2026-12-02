import { notFound } from 'next/navigation'
import { FileText, Sparkles } from 'lucide-react'
import { ListNumbers, UploadSimple } from '@phosphor-icons/react/dist/ssr'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { DeleteQuestionButton, QuestionForm } from '@/components/tasks/staff-forms'
import { Chip, ExamHead, Panel } from '@/components/exam-papers/look'
import { PaperControls, PaperFileTools } from '@/components/exam-papers/staff-forms'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { getPaperToEdit } from '@/modules/exam-papers/application/use-cases'
import { ExamPaperNotFoundError } from '@/modules/exam-papers/domain/exam-papers'

async function orNotFound<T>(p: Promise<T>): Promise<T> {
  try {
    return await p
  } catch (e) {
    if (e instanceof ExamPaperNotFoundError) notFound()
    throw e
  }
}

const LETTERS = ['A', 'B', 'C', 'D']

/** Configure → one previous year paper: upload it, read or type its questions, check them and publish. */
export default async function ConfigurePaperPage({ params }: { params: Promise<{ key: string; paperId: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'exam-paper:manage')) return <NotInYourRole what="managing previous year papers" />
  const { key: raw, paperId } = await params
  const key = decodeURIComponent(raw)
  const back = '/settings/papers'
  const { exam, paper, questions } = await orNotFound(getPaperToEdit(examPaperRepository, key, paperId))

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <ExamHead back={back} backLabel="Previous year papers" kicker={`${exam.name} · ${paper.year}`} title={paper.title}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            <Chip tone={paper.published ? 'live' : 'draft'}>{paper.published ? 'Live' : 'Draft'}</Chip>
            <Chip>{questions.length} questions</Chip>
            {paper.source && <Chip>Source: {paper.source}</Chip>}
          </div>
          <PaperControls paperId={paper.id} published={paper.published} backHref={back} />
        </div>
      </ExamHead>
      <AgentNotes place="exam-paper" id={paper.id} label={paper.title} kindLabel="Paper" permission="exam-paper:view" />

      <Panel title="The paper" icon={UploadSimple}>
        <div className="space-y-3">
          {paper.storageKey ? (
            <a href={`/api/exam-papers/${paper.id}/file`} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-xl bg-muted/60 p-3 text-sm font-semibold hover:bg-muted">
              <FileText className="size-5 shrink-0 text-[#14153b]" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{paper.filename ?? 'Paper'}</span>
              <span className="text-xs text-[#2757b8]">Open</span>
            </a>
          ) : (
            <p className="text-sm text-muted-foreground">Upload the question paper so students can read it, and so the AI can copy its questions.</p>
          )}
          <PaperFileTools paperId={paper.id} hasFile={!!paper.storageKey} />
        </div>
      </Panel>

      {questions.length > 0 && !paper.published && (
        <div className="flex items-start gap-3 rounded-[20px] bg-[#14153b] p-4 text-white">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#f2b705] text-[#14153b]">
            <Sparkles className="size-4" aria-hidden />
          </span>
          <p className="text-sm">
            <span className="font-bold">Check before publishing.</span> Compare each answer with PSC’s official answer key, delete anything wrong, then publish.
          </p>
        </div>
      )}

      <Panel title="Questions" icon={ListNumbers} right={<span className="text-xs font-bold text-white/70">{questions.length}</span>}>
        {questions.length > 0 && (
          <ol className="mb-4 divide-y divide-border overflow-hidden rounded-xl border border-border">
            {questions.map((q, i) => (
              <li key={q.id} className="flex items-start gap-3 p-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-[#14153b] text-xs font-bold text-white">{i + 1}</span>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">{q.text}</p>
                  <ul className="mt-1 grid gap-x-4 gap-y-0.5 text-xs text-muted-foreground sm:grid-cols-2">
                    {q.options.map((o, oi) => (
                      <li key={oi} className={oi === q.correctIndex ? 'font-semibold text-emerald-700' : undefined}>
                        {LETTERS[oi]}. {o}
                      </li>
                    ))}
                  </ul>
                  {q.explanation && <p className="mt-1 text-xs text-muted-foreground">{q.explanation}</p>}
                </div>
                <DeleteQuestionButton questionId={q.id} endpoint={`/api/exam-papers/${paper.id}/questions`} />
              </li>
            ))}
          </ol>
        )}
        <details className="rounded-xl border border-dashed border-border" open={questions.length === 0}>
          <summary className="cursor-pointer list-none p-3 text-sm font-semibold text-[#2757b8] [&::-webkit-details-marker]:hidden">+ Type a question</summary>
          <div className="p-3 pt-0">
            <QuestionForm endpoint={`/api/exam-papers/${paper.id}/questions`} />
          </div>
        </details>
      </Panel>
    </div>
  )
}
