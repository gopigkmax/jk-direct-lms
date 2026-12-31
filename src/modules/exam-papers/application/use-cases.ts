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
  inTime,
  normalizeDuration,
  secondsLeft,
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
import { lostQuestions } from './question-paper'
import { normalizePaperCode, parseAnswerKey } from '../domain/answer-key'
import { bookletOf, normalizeReadQuestions, type ReadOptions, type ReadPaper } from '../domain/paper-reading'
import type { ExamPaperRepository, KeyTextLoader, PaperFileLoader, PaperReader, PaperStart, StoredPaper } from './ports'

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
  /** The time ran out before these answers arrived: the ones saved in time were marked instead. */
  late?: boolean
}

function resultOf(questions: PaperQuestion[], answers: (number | null)[]): PaperQuizResult {
  return {
    ...scoreAttempt(questions, answers),
    review: questions.map((q, i) => ({ text: q.text, options: q.options, correctIndex: q.correctIndex, chosen: answers[i] ?? null, explanation: q.explanation })),
  }
}

const forStudent = (q: PaperQuestion) => ({ id: q.id, text: q.text, options: q.options })
/** The questions a paper asks: all but the ones PSC deleted. */
const asked = (questions: PaperQuestion[]) => questions.filter((q) => !q.deleted)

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
        cancelledCount: p.cancelledCount,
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
    questions: asked(questions).map(forStudent),
    deleted: questions.length - asked(questions).length,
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

/** Marks the answers and saves the attempt. With a start, ends it too (false = someone already had). */
async function mark(repo: ExamPaperRepository, on: { examId: string; paperId: string | null; appUserId: string }, questions: PaperQuestion[], answers: (number | null)[], startId?: string) {
  const marked = scoreAttempt(questions, answers)
  const attempt = {
    ...on,
    questionIds: questions.map((q) => q.id),
    score: marked.score,
    total: marked.total,
    correct: marked.correct,
    wrong: marked.wrong,
    answers,
  }
  if (!startId) await repo.saveAttempt(attempt)
  else if (!(await repo.closeStart(startId, attempt))) throw new ExamPaperValidationError('these answers were already handed in')
  return resultOf(questions, answers)
}

/** The questions a running start asked, in its order (a question staff removed since is left out). */
function startedQuestions(start: PaperStart, questions: PaperQuestion[], answers: (number | null)[]) {
  const byId = new Map(questions.map((q) => [q.id, q]))
  const kept = start.questionIds.map((id, i) => ({ q: byId.get(id), a: answers[i] ?? null })).filter((x): x is { q: PaperQuestion; a: number | null } => !!x.q)
  return { questions: kept.map((x) => x.q), answers: kept.map((x) => x.a) }
}

async function timedPaper(repo: ExamPaperRepository, key: string, paperId: string, appUserId: string) {
  const { exam, paper } = await paperOf(repo, key, paperId, { canManage: false, appUserId })
  if (!paper.durationMinutes) throw new ExamPaperValidationError('this paper has no time limit')
  return { exam, paper, minutes: paper.durationMinutes }
}

/**
 * Start (or go on with) a timed paper. The server's clock starts here. A start whose time ran out
 * without being handed in is marked with what was saved, and a fresh one begins.
 */
export async function startPaper(repo: ExamPaperRepository, key: string, paperId: string, appUserId: string, now = new Date()) {
  const { exam, paper, minutes } = await timedPaper(repo, key, paperId, appUserId)
  const all = await repo.listQuestions(paper.id)
  const questions = asked(all)
  if (questions.length === 0) throw new ExamPaperValidationError('this paper has no questions yet')
  let start = await repo.findStart(paper.id, appUserId)
  // Out of time, or the paper's questions changed under it: that go is over.
  const stale = start && (secondsLeft(start.startedAt, start.durationMinutes, now) <= 0 || start.questionIds.join() !== questions.map((q) => q.id).join())
  if (start && stale) {
    if (start.answers.some((a) => a !== null)) {
      const old = startedQuestions(start, all, start.answers)
      await mark(repo, { examId: exam.id, paperId: paper.id, appUserId }, old.questions, old.answers, start.id)
    } else {
      // Nothing was answered: no attempt worth keeping.
      await repo.deleteStart(start.id)
    }
    start = null
  }
  start ??= await repo.createStart({ paperId: paper.id, appUserId, durationMinutes: minutes, questionIds: questions.map((q) => q.id), startedAt: now })
  return {
    startId: start.id,
    secondsLeft: Math.max(0, secondsLeft(start.startedAt, start.durationMinutes, now)),
    answers: cleanAnswers(start.answers, questions.length),
  }
}

/** Keep the answers chosen so far, while the clock is running: what counts if the hand-in is late. */
export async function savePaperProgress(repo: ExamPaperRepository, key: string, paperId: string, appUserId: string, answers: unknown, now = new Date()) {
  const { paper } = await timedPaper(repo, key, paperId, appUserId)
  const start = await repo.findStart(paper.id, appUserId)
  if (!start || !inTime(start.startedAt, start.durationMinutes, now)) throw new ExamPaperValidationError('the time for this paper is over')
  await repo.saveStartAnswers(start.id, cleanAnswers(answers, start.questionIds.length))
}

/**
 * Hand in a quiz. `paperId` names one paper; without it, `questionIds` are the mixed quiz's
 * questions, checked against the exam's published papers. Marked at once and saved. A timed paper
 * must have been started; answers arriving after the time are not taken.
 */
export async function submitPaperQuiz(
  repo: ExamPaperRepository,
  key: string,
  appUserId: string,
  body: { paperId?: unknown; questionIds?: unknown; answers?: unknown },
  now = new Date(),
): Promise<PaperQuizResult> {
  const exam = await repo.findExamByKey(key)
  if (!exam) throw new ExamPaperNotFoundError('exam')
  const on = { examId: exam.id, paperId: null as string | null, appUserId }
  let questions: PaperQuestion[]
  if (typeof body.paperId === 'string' && body.paperId) {
    const { paper } = await paperOf(repo, key, body.paperId, { canManage: false, appUserId })
    on.paperId = paper.id
    const all = await repo.listQuestions(paper.id)
    // A start keeps its limit even if staff change the paper's while someone is writing.
    const start = await repo.findStart(paper.id, appUserId)
    if (start) {
      const late = !inTime(start.startedAt, start.durationMinutes, now)
      const taken = startedQuestions(start, all, late ? start.answers : cleanAnswers(body.answers, start.questionIds.length))
      return { ...(await mark(repo, on, taken.questions, taken.answers, start.id)), late }
    }
    if (paper.durationMinutes) throw new ExamPaperValidationError('this paper is timed: start it before handing in')
    questions = asked(all)
  } else {
    questions = resolveMixedQuestions(body.questionIds, await repo.listPublishedQuestions(exam.id))
  }
  if (questions.length === 0) throw new ExamPaperValidationError('this paper has no questions yet')
  return mark(repo, on, questions, cleanAnswers(body.answers, questions.length))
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
export async function updatePaper(repo: ExamPaperRepository, paperId: string, input: { year?: unknown; title?: unknown; source?: unknown; published?: unknown; durationMinutes?: unknown }, thisYear: number) {
  const paper = await staffPaper(repo, paperId)
  const data: Parameters<ExamPaperRepository['updatePaper']>[1] = {}
  if (input.year !== undefined || input.title !== undefined || input.source !== undefined) {
    Object.assign(data, normalizePaperDetails({ year: input.year ?? paper.year, title: input.title ?? paper.title, source: input.source ?? paper.source }, '', thisYear))
  }
  if (input.durationMinutes !== undefined) data.durationMinutes = normalizeDuration(input.durationMinutes)
  if (input.published !== undefined) {
    if (typeof input.published !== 'boolean') throw new ExamPaperValidationError('published must be true or false')
    if (input.published) {
      const count = asked(await repo.listQuestions(paper.id)).length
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

export async function updatePaperQuestion(repo: ExamPaperRepository, paperId: string, questionId: string, input: Parameters<typeof normalizePaperQuestion>[0]) {
  if (!(await repo.updateQuestion(paperId, questionId, normalizePaperQuestion(input)))) throw new ExamPaperNotFoundError('question')
}

export async function deletePaperQuestion(repo: ExamPaperRepository, paperId: string, questionId: string) {
  if (!(await repo.deleteQuestion(paperId, questionId))) throw new ExamPaperNotFoundError('question')
}

/** The uploaded answer key has arrived; remember it on the paper. */
export async function attachKeyFile(repo: ExamPaperRepository, paperId: string, file: { keyStorageKey: string; keyFilename: string }) {
  const paper = await staffPaper(repo, paperId)
  await repo.setKeyFile(paper.id, file)
  return paper
}

/** PSC's key for this paper, checked: the final one, for the same code, with the paper's booklet known. */
export function keyFor(text: string, read: ReadPaper, paper: { filename: string | null; pscCode: string | null }): NonNullable<ReadOptions['key']> {
  const key = parseAnswerKey(text)
  if (key.answers.size === 0) throw new ExamPaperValidationError('no answers could be read from the answer key file: upload PSC’s Final Answer Key PDF')
  if (!key.final) throw new ExamPaperValidationError('that is not the Final Answer Key: a provisional key can still change')
  const paperCode = normalizePaperCode(paper.pscCode) ?? normalizePaperCode(read.paper_code)
  if (key.code && paperCode && key.code !== paperCode) throw new ExamPaperValidationError(`the answer key is for paper ${key.code}, but this is paper ${paperCode}`)
  const booklet = bookletOf(read.booklet_code, paper.filename)
  if (!booklet) throw new ExamPaperValidationError('the paper’s booklet letter (A, B, C or D) could not be read, so the key cannot be matched')
  return { answers: key.answers, booklet }
}

/** Staff: the AI copies the paper's questions out of its file; the answers come from PSC's key when one is uploaded. */
export async function readQuestionsFromFile(repo: ExamPaperRepository, reader: PaperReader, loadFile: PaperFileLoader, loadKey: KeyTextLoader, paperId: string, actorId: string | null) {
  const paper = await staffPaper(repo, paperId)
  const exam = await repo.findExamById(paper.examId)
  const file = await loadFile(paper)
  if (!file) throw new ExamPaperValidationError('upload the paper as a PDF or photo first (up to 25 MB)')
  const keyText = paper.keyStorageKey ? await loadKey(paper.keyStorageKey) : null
  if (paper.keyStorageKey && !keyText) throw new ExamPaperValidationError('the answer key file could not be opened: upload it again')
  const existing = await repo.listQuestions(paper.id)
  const raw = await reader.read({ examName: exam?.name ?? paper.title, year: paper.year, file }, actorId)
  const { questions, leftOut } = normalizeReadQuestions(raw, {
    existingQuestions: existing,
    existingNumbers: existing.flatMap((q) => (q.number === null ? [] : [q.number])),
    room: MAX_PAPER_QUESTIONS - existing.length,
    key: keyText ? keyFor(keyText, raw, paper) : undefined,
  })
  const added = questions.length ? await repo.addQuestions(paper.id, questions) : 0
  // The time on the cover, unless staff already set one.
  const minutes = raw.duration_minutes
  if (added && paper.durationMinutes === null && minutes !== null && minutes >= 1 && minutes <= 300) await repo.updatePaper(paper.id, { durationMinutes: minutes })
  const missed = [...leftOut, ...lostQuestions(raw)]
  return { paper, added, skipped: missed.length, leftOut: missed }
}

/** The bucket key of a paper's file, for a download. Students only get published papers. */
export async function paperFileKey(repo: ExamPaperRepository, paperId: string, canManage: boolean): Promise<string> {
  const paper = await repo.findPaper(paperId)
  if (!paper || !paper.storageKey || (!paper.published && !canManage)) throw new ExamPaperNotFoundError('paper')
  return paper.storageKey
}
