import { notFound } from 'next/navigation'
import { FileText } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { QuizPlayer } from '@/components/subjects/quiz-player'
import { ACCENT, Chip, ExamHead } from '@/components/exam-papers/look'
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
  const { exam, paper, questions, tries, best } = await orNotFound(getPaperQuiz(examPaperRepository, key, paperId, session.user.id))
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <ExamHead back={back} backLabel={exam.name} kicker={`${exam.name} · ${paper.year}`} title={paper.title}>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip>{questions.length} questions</Chip>
          {paper.source && <Chip>Source: {paper.source}</Chip>}
          {paper.storageKey && (
            <a href={`/api/exam-papers/${paper.id}/file`} target="_blank" rel="noopener" className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#14153b] px-3 text-xs font-bold text-white">
              <FileText className="size-3.5" aria-hidden /> Read the paper
            </a>
          )}
        </div>
      </ExamHead>
      <AgentNotes place="exam-paper" id={paper.id} label={paper.title} kindLabel="Paper" permission="exam-paper:view" />
      {questions.length === 0 ? (
        <p className="rounded-[22px] bg-white p-6 text-center text-sm text-muted-foreground ring-1 ring-[#ebe4d2]">This paper has no quiz yet. Read the paper above.</p>
      ) : (
        <QuizPlayer endpoint={`/api/exams/${encodeURIComponent(key)}/attempts`} extraBody={{ paperId: paper.id }} questions={questions} best={best} tries={tries} accent={ACCENT} />
      )}
    </div>
  )
}
