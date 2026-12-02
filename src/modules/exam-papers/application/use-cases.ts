/**
 * Previous year papers — use-cases. Staff attach papers (a file and/or typed questions) to an
 * exam name; students read the published ones and take quizzes built from their questions.
 * Depends on ports only (testable with a fake repository).
 */
import {
  ExamPaperNotFoundError,
  ExamPaperValidationError,
  MAX_PAPER_QUESTIONS,
  MIXED_QUIZ_SIZE,
  cleanAnswers,
  examKeyOf,
  normalizeExamName,
  normalizePaperDetails,
  normalizePaperQuestion,
  pct,
  pickMixed,
  resolveMixedQuestions,
  scoreAttempt,
  sortPapers,
  type PaperQuestion,
} from '../domain/exam-papers'
import { normalizeReadQuestions } from '../domain/paper-reading'
import type { ExamPaperRepository, PaperFileLoader, PaperReader, StoredPaper } from './ports'

export interface Viewer {
  canManage: boolean
  appUserId: string | null
}

/** What a quiz hands back: the marks and the key. Same shape as subject quizzes. */
export interface PaperQuizResult {
  score: number
  total: number
  correct: number
  wrong: number
  unanswered: number
  review: { text: string; options: string[]; correctIndex: number; chosen: number | null; explanation: string | null }[]
}

function resultOf(questions: PaperQuestion[], answers: (number | null)[]): PaperQuizResult {
  return {
    ...scoreAttempt(questions, answers),
    review: questions.map((q, i) => ({ text: q.text, options: q.options, correctIndex: q.correctIndex, chosen: answers[i] ?? null, explanation: q.explanation })),
  }
}

const forStudent = (q: PaperQuestion) => ({ id: q.id, text: q.text, options: q.options })

/** The exams that have papers, for the list page. Students see only exams with published papers. */
export async function listExams(repo: ExamPaperRepository, who: Viewer) {
  const exams = await repo.listExams(who.canManage)
  return exams.filter((e) => who.canManage || e.papers > 0).sort((a, b) => a.name.localeCompare(b.name))
}

/** Where Home's "Next exam" card leads: the exam named by a dated exam's title. */
export function examHref(title: string): string | null {
  const key = examKeyOf(title)
  return key ? `/exams/${encodeURIComponent(key)}` : null
}

/**
 * One exam's page. An exam with no papers yet still opens (Home links to it by name), as an
 * empty exam named after the dated exam when there is one.
 */
export async function getExamPage(repo: ExamPaperRepository, key: string, who: Viewer, fallbackName: string | null) {
  const exam = await repo.findExamByKey(key)
  if (!exam) return { exam: null, name: fallbackName ?? key.toUpperCase(), papers: [], attempts: [], mixedAvailable: 0 }
  const [papers, attempts] = await Promise.all([repo.listPapers(exam.id, who.canManage), who.appUserId ? repo.listAttempts(exam.id, who.appUserId) : Promise.resolve([])])
  const live = papers.filter((p) => p.published)
  const titles = new Map(papers.map((p) => [p.id, p.title]))
  return {
    exam,
    name: exam.name,
    papers: sortPapers(papers).map((p) => {
      const mine = attempts.filter((a) => a.paperId === p.id)
      return {
        id: p.id,
        year: p.year,
        title: p.title,
        source: p.source,
        published: p.published,
        hasFile: !!p.storageKey,
        questionCount: p.questionCount,
        best: mine.length ? Math.max(...mine.map((a) => pct(a.score, a.total))) : null,
        tries: mine.length,
      }
    }),
    attempts: attempts.slice(0, 10).map((a) => ({ id: a.id, label: a.paperId ? (titles.get(a.paperId) ?? 'A removed paper') : 'Mixed from all years', pct: pct(a.score, a.total), correct: a.correct, total: a.total, at: a.createdAt })),
    mixedAvailable: live.reduce((n, p) => n + p.questionCount, 0),
  }
}

async function paperOf(repo: ExamPaperRepository, key: string, paperId: string, who: Viewer) {
  const [exam, paper] = await Promise.all([repo.findExamByKey(key), repo.findPaper(paperId)])
  if (!exam || !paper || paper.examId !== exam.id || (!paper.published && !who.canManage)) throw new ExamPaperNotFoundError('paper')
  return { exam, paper }
}

/** Staff: a paper with its questions (answers shown). */
export async function getPaperToEdit(repo: ExamPaperRepository, key: string, paperId: string) {
  const { exam, paper } = await paperOf(repo, key, paperId, { canManage: true, appUserId: null })
  return { exam, paper, questions: await repo.listQuestions(paper.id) }
}

/** A student opening a paper's quiz: questions without answers, and their past tries on it. */
export async function getPaperQuiz(repo: ExamPaperRepository, key: string, paperId: string, appUserId: string) {
  const { exam, paper } = await paperOf(repo, key, paperId, { canManage: false, appUserId })
  const [questions, attempts] = await Promise.all([repo.listQuestions(paper.id), repo.listAttempts(exam.id, appUserId)])
  const mine = attempts.filter((a) => a.paperId === paper.id)
  return {
    exam,
    paper,
    questions: questions.map(forStudent),
    tries: mine.length,
    best: mine.length ? Math.max(...mine.map((a) => pct(a.score, a.total))) : null,
  }
}

/** A fresh mixed quiz: questions drawn at random from every published paper of the exam. */
export async function getMixedQuiz(repo: ExamPaperRepository, key: string, appUserId: string, random: () => number = Math.random) {
  const exam = await repo.findExamByKey(key)
  if (!exam) throw new ExamPaperNotFoundError('exam')
  const [pool, attempts] = await Promise.all([repo.listPublishedQuestions(exam.id), repo.listAttempts(exam.id, appUserId)])
  const mine = attempts.filter((a) => a.paperId === null)
  return {
    exam,
    questions: pickMixed(pool, MIXED_QUIZ_SIZE, random).map(forStudent),
    tries: mine.length,
    best: mine.length ? Math.max(...mine.map((a) => pct(a.score, a.total))) : null,
  }
}

/**
 * Hand in a quiz. `paperId` names one paper; without it, `questionIds` are the mixed quiz's
 * questions, checked against the exam's published papers. Marked at once and saved.
 */
export async function submitPaperQuiz(
  repo: ExamPaperRepository,
  key: string,
  appUserId: string,
  body: { paperId?: unknown; questionIds?: unknown; answers?: unknown },
): Promise<PaperQuizResult> {
  const exam = await repo.findExamByKey(key)
  if (!exam) throw new ExamPaperNotFoundError('exam')
  let paperId: string | null = null
  let questions: PaperQuestion[]
  if (typeof body.paperId === 'string' && body.paperId) {
    const { paper } = await paperOf(repo, key, body.paperId, { canManage: false, appUserId })
    paperId = paper.id
    questions = await repo.listQuestions(paper.id)
  } else {
    questions = resolveMixedQuestions(body.questionIds, await repo.listPublishedQuestions(exam.id))
  }
  if (questions.length === 0) throw new ExamPaperValidationError('this paper has no questions yet')
  const answers = cleanAnswers(body.answers, questions.length)
  const marked = scoreAttempt(questions, answers)
  await repo.saveAttempt({
    examId: exam.id,
    paperId,
    appUserId,
    questionIds: questions.map((q) => q.id),
    score: marked.score,
    total: marked.total,
    correct: marked.correct,
    wrong: marked.wrong,
    answers,
  })
  return resultOf(questions, answers)
}

// ── Staff ────────────────────────────────────────────────────────────────────

/** Add a paper (as a draft) to an exam, making the exam on its first paper. */
export async function addPaper(repo: ExamPaperRepository, input: { examName?: unknown; year?: unknown; title?: unknown; source?: unknown }, createdById: string | null, thisYear: number) {
  const { name, key } = normalizeExamName(input.examName)
  const exam = (await repo.findExamByKey(key)) ?? (await repo.upsertExam(key, name))
  const details = normalizePaperDetails(input, exam.name, thisYear)
  const paper = await repo.addPaper({ examId: exam.id, ...details, createdById })
  return { exam, paper }
}

async function staffPaper(repo: ExamPaperRepository, paperId: string): Promise<StoredPaper> {
  const paper = await repo.findPaper(paperId)
  if (!paper) throw new ExamPaperNotFoundError('paper')
  return paper
}

/** Edit a paper's details or publish it. A paper goes live only with questions or a file. */
export async function updatePaper(repo: ExamPaperRepository, paperId: string, input: { year?: unknown; title?: unknown; source?: unknown; published?: unknown }, thisYear: number) {
  const paper = await staffPaper(repo, paperId)
  const data: Parameters<ExamPaperRepository['updatePaper']>[1] = {}
  if (input.year !== undefined || input.title !== undefined || input.source !== undefined) {
    Object.assign(data, normalizePaperDetails({ year: input.year ?? paper.year, title: input.title ?? paper.title, source: input.source ?? paper.source }, '', thisYear))
  }
  if (input.published !== undefined) {
    if (typeof input.published !== 'boolean') throw new ExamPaperValidationError('published must be true or false')
    if (input.published) {
      const count = (await repo.listQuestions(paper.id)).length
      if (count === 0 && !paper.storageKey) throw new ExamPaperValidationError('add the paper’s file or its questions before publishing')
    }
    data.published = input.published
  }
  await repo.updatePaper(paper.id, data)
  return paper
}

export async function deletePaper(repo: ExamPaperRepository, paperId: string) {
  const paper = await staffPaper(repo, paperId)
  await repo.deletePaper(paper.id)
  return paper
}

/** The uploaded file has arrived (size checked by storage); remember it on the paper. */
export async function attachPaperFile(repo: ExamPaperRepository, paperId: string, file: { storageKey: string; filename: string; contentType: string; bytes: number }) {
  const paper = await staffPaper(repo, paperId)
  await repo.setPaperFile(paper.id, file)
  return paper
}

export async function addPaperQuestion(repo: ExamPaperRepository, paperId: string, input: Parameters<typeof normalizePaperQuestion>[0]) {
  const paper = await staffPaper(repo, paperId)
  const q = normalizePaperQuestion(input)
  const count = (await repo.listQuestions(paper.id)).length
  if (count >= MAX_PAPER_QUESTIONS) throw new ExamPaperValidationError(`a paper holds up to ${MAX_PAPER_QUESTIONS} questions`)
  await repo.addQuestions(paper.id, [q])
  return paper
}

export async function deletePaperQuestion(repo: ExamPaperRepository, paperId: string, questionId: string) {
  if (!(await repo.deleteQuestion(paperId, questionId))) throw new ExamPaperNotFoundError('question')
}

/** Staff: the AI copies the paper's questions out of its file and adds them to the paper. */
export async function readQuestionsFromFile(repo: ExamPaperRepository, reader: PaperReader, loadFile: PaperFileLoader, paperId: string, actorId: string | null) {
  const paper = await staffPaper(repo, paperId)
  const exam = await repo.findExamById(paper.examId)
  const file = await loadFile(paper)
  if (!file) throw new ExamPaperValidationError('upload the paper as a PDF or photo first (up to 25 MB)')
  const existing = await repo.listQuestions(paper.id)
  const raw = await reader.read({ examName: exam?.name ?? paper.title, year: paper.year, file }, actorId)
  const { questions, skipped } = normalizeReadQuestions(raw, existing.map((q) => q.text), MAX_PAPER_QUESTIONS - existing.length)
  const added = questions.length ? await repo.addQuestions(paper.id, questions) : 0
  return { paper, added, skipped }
}

/** The bucket key of a paper's file, for a download. Students only get published papers. */
export async function paperFileKey(repo: ExamPaperRepository, paperId: string, canManage: boolean): Promise<string> {
  const paper = await repo.findPaper(paperId)
  if (!paper || !paper.storageKey || (!paper.published && !canManage)) throw new ExamPaperNotFoundError('paper')
  return paper.storageKey
}
