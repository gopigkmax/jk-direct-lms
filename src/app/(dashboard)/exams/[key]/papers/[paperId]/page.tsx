import { notFound } from 'next/navigation'
import { FileText } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { EmptyState, RingCard } from '@/components/app-shell/detail-ui'
import { PaperExam } from '@/components/exam-papers/paper-exam'
import { Chip, EXAM_HEX, ExamHead } from '@/components/exam-papers/look'
import { examPaperRepository } from '@/modules/exam-papers/infrastructure/prisma-exam-paper-repository'
import { getPaperQuiz } from '@/modules/exam-papers/application/use-cases'
import { ExamPaperNotFoundError } from '@/modules/exam-papers/domain/exam-papers'

async function orNotFound<T>(p: Promise<T>): Promise<T> {
  try {
    return await p
  } catch (e) {
    if (e instanceof ExamPaperNotFoundError) notFound()
    throw e
  }
}

/** One previous year paper: read it and take its quiz. (Staff edit papers in Configure.) */
export default async function PaperPage({ params }: { params: Promise<{ key: string; paperId: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'exam-paper:view')) return <NotInYourRole what="previous year papers" />
  const { key: raw, paperId } = await params
  const key = decodeURIComponent(raw)
  const back = `/exams/${encodeURIComponent(key)}`
  // Editing a paper is in Configure (/settings/papers); here everyone sees the student's page.

  if (!session.user?.id) return <NotInYourRole what="previous year papers" />
  const { exam, paper, questions, deleted, tries, best } = await orNotFound(getPaperQuiz(examPaperRepository, key, paperId, session.user.id))
  return (
    <div className="mx-auto max-w-5xl">
      <ExamHead
        back={back}
        backLabel={exam.name}
        kicker={`${exam.name} · ${paper.year}`}
        title={paper.title}
        right={best !== null ? <RingCard hex={EXAM_HEX} fraction={best / 100} center={`${best}%`} title="Your best" sub={`${tries} ${tries === 1 ? 'try' : 'tries'}`} /> : undefined}
        chips={
          <>
            <Chip>{questions.length} questions</Chip>
            {paper.durationMinutes && <Chip>{paper.durationMinutes} minutes</Chip>}
            {paper.source && <Chip>Source: {paper.source}</Chip>}
            {paper.storageKey && (
              <a href={`/api/exam-papers/${paper.id}/file`} target="_blank" rel="noopener" className="inline-flex h-7 items-center gap-1.5 rounded-full bg-night px-3 text-xs font-bold text-on-night hover:opacity-90">
                <FileText className="size-3.5" aria-hidden /> Read the paper
              </a>
            )}
          </>
        }
      />
      <AgentNotes place="exam-paper" id={paper.id} label={paper.title} kindLabel="Paper" permission="exam-paper:view" />
      {questions.length === 0 ? (
        <EmptyState art={<FileText className="size-8 text-[#d23c66]" aria-hidden />} title="This paper has no quiz yet" sub="Read the paper above." className="bg-surface" />
      ) : (
        <PaperExam endpoint={`/api/exams/${encodeURIComponent(key)}/attempts`} extraBody={{ paperId: paper.id }} title={`${exam.name} ${paper.year}`} storageKey={`paper-exam:${paper.id}`} questions={questions} best={best} tries={tries} deleted={deleted} durationMinutes={paper.durationMinutes} startEndpoint={`/api/exams/${encodeURIComponent(key)}/papers/${paper.id}/start`} />
      )}
    </div>
  )
}
