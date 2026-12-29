import { notFound } from 'next/navigation'
import { FileText, Sparkles } from 'lucide-react'
import { ListNumbers, UploadSimple } from '@phosphor-icons/react/dist/ssr'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { Board, Figure } from '@/components/app-shell/module-ui'
import { SideBlock, Steps } from '@/components/app-shell/detail-ui'
import { EditQuestionButton } from '@/components/exam-papers/question-editor'
import { DeleteQuestionButton, QuestionForm } from '@/components/tasks/staff-forms'
import { Chip, EXAM_HEX, ExamHead, Panel } from '@/components/exam-papers/look'
import { PaperControls, PaperFileTools, TimeLimitForm } from '@/components/exam-papers/staff-forms'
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
  const explained = questions.filter((q) => q.explanation).length

  const side = (
    <>
      <SideBlock title="Before publishing">
        <Steps
          hex={EXAM_HEX}
          steps={[
            { label: 'Upload the paper', sub: paper.storageKey ? (paper.filename ?? 'Uploaded') : 'So students can read it', state: paper.storageKey ? 'done' : 'now' },
            { label: 'Add its questions', sub: questions.length ? `${questions.length} added` : 'Read them with AI, or type them', state: questions.length ? 'done' : paper.storageKey ? 'now' : 'todo' },
            { label: 'Check every answer', sub: 'Against the official answer key', state: paper.published ? 'done' : questions.length ? 'now' : 'todo' },
            { label: 'Publish', sub: paper.published ? 'Students can see it' : 'Students see it once live', state: paper.published ? 'done' : 'todo' },
          ]}
        />
      </SideBlock>
      <SideBlock title="This paper">
        <div className="grid grid-cols-3 gap-1.5">
          <Figure value={questions.length} label="Questions" tone="coral" />
          <Figure value={explained} label="Explained" tone="green" />
          <Figure value={paper.year} label="Year" tone="slate" />
        </div>
        <div className="mt-3">
          <TimeLimitForm paperId={paper.id} minutes={paper.durationMinutes} />
        </div>
      </SideBlock>
    </>
  )

  return (
    <div>
      <ExamHead
        back={back}
        backLabel="Previous year papers"
        kicker={`${exam.name} · ${paper.year}`}
        title={paper.title}
        right={<PaperControls paperId={paper.id} published={paper.published} backHref={back} />}
        chips={
          <>
            <Chip tone={paper.published ? 'live' : 'draft'}>{paper.published ? 'Live' : 'Draft'}</Chip>
            <Chip>{questions.length} questions</Chip>
            {paper.source && <Chip>Source: {paper.source}</Chip>}
          </>
        }
      />
      <AgentNotes place="exam-paper" id={paper.id} label={paper.title} kindLabel="Paper" permission="exam-paper:view" />

      <Board side={side}>
        <Panel title="The paper" icon={UploadSimple}>
          <div className="space-y-3">
            {paper.storageKey ? (
              <a href={`/api/exam-papers/${paper.id}/file`} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-xl bg-[#FDECEA] p-3 text-sm font-semibold transition hover:bg-[#fbe0dc]">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface shadow-sm" style={{ color: EXAM_HEX }}>
                  <FileText className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1 truncate">{paper.filename ?? 'Paper'}</span>
                <span className="text-xs font-bold" style={{ color: EXAM_HEX }}>
                  Open
                </span>
              </a>
            ) : (
              <p className="text-sm text-muted-foreground">Upload the question paper so students can read it, and so the AI can copy its questions.</p>
            )}
            <PaperFileTools paperId={paper.id} hasFile={!!paper.storageKey} hasKey={!!paper.keyStorageKey} />
            <p className="text-xs text-muted-foreground">{paper.keyStorageKey ? `Answers are read from ${paper.keyFilename ?? 'the uploaded key'}.` : 'Upload PSC’s Final Answer Key before reading: the AI never guesses answers.'}</p>
          </div>
        </Panel>

        {questions.length > 0 && !paper.published && (
          <div className="flex items-start gap-3 rounded-2xl bg-lilac p-4 text-fg">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-[#f2b705] text-[#14153b]">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <p className="text-sm">
              <span className="font-bold">Check before publishing.</span> Compare each answer with PSC’s official answer key, delete anything wrong, then publish.
            </p>
          </div>
        )}

        <Panel title="Questions" icon={ListNumbers} right={questions.length}>
          {questions.length > 0 && (
            <ol className="mb-4 divide-y divide-[#EEF0F5] overflow-hidden rounded-xl ring-1 ring-[#EEF0F5]">
              {questions.map((q, i) => (
                <li key={q.id} className="flex items-start gap-3 p-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-night text-xs font-bold text-on-night">{q.number ?? i + 1}</span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium">{q.text}</p>
                    {q.deleted && <p className="mt-1 text-xs font-bold text-red-700">Deleted in PSC’s final key: not asked or marked</p>}
                    <ul className="mt-1.5 grid gap-1 text-xs sm:grid-cols-2">
                      {q.options.map((o, oi) => (
                        <li key={oi} className={!q.deleted && oi === q.correctIndex ? 'rounded-md bg-emerald-50 px-2 py-1 font-semibold text-emerald-800' : 'rounded-md bg-[#FAFBFE] px-2 py-1 text-muted-foreground'}>
                          {LETTERS[oi]}. {o}
                        </li>
                      ))}
                    </ul>
                    {q.explanation && <p className="mt-1.5 text-xs text-muted-foreground">{q.explanation}</p>}
                  </div>
                  <span className="flex shrink-0"><EditQuestionButton question={{ id: q.id, text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation }} endpoint={`/api/exam-papers/${paper.id}/questions`} /><DeleteQuestionButton questionId={q.id} endpoint={`/api/exam-papers/${paper.id}/questions`} /></span>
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
      </Board>
    </div>
  )
}
