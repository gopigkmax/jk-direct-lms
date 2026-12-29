/** Use-cases for the monthly exams (current affairs, maths, vocabulary) and their notes. */
import { checkedQuestions, type LeftOut } from '@/modules/exam-papers/domain/paper-reading'
import { normalizeNewQuestion, scoreAttempt } from '@/modules/tests/domain/mock-test'
import { SUBMIT_GRACE_SECONDS, TaskConflictError, TaskNotFoundError, TaskValidationError, dateInIst, secondsLeft } from '../domain/task'
import { EXAM_SUBJECTS, MONTHLY_QUESTIONS, SUBJECT_NAME, addMonths, currentMonthlyExam, defaultMonthlyExam, monthOf, monthlyStatus, normalizeMonthlyExam, type ExamSubject, type MonthlyStatus } from '../domain/monthly-exam'
import type { MonthlyExamRepository, MonthlyExamSummary, MonthlyMaterialRow, MonthlyQuestionRow, MonthlyResultRow, NewMonthlyQuestion } from './ports'
import { bothWordings } from './translate-questions'
import { askedView, resultOf, type ExamQuestionView, type TaskExamResult } from './use-cases'

/** Where a month's files live in the bucket (the folder is from when there was only current affairs). */
export const monthlyMaterialFolder = (examId: string) => `current-affairs/${examId}/materials`
export const monthlyPaperFolder = (examId: string) => `current-affairs/${examId}/question-paper`

async function mustFind(repo: MonthlyExamRepository, id: string): Promise<MonthlyExamSummary> {
  const exam = await repo.find(id)
  if (!exam) throw new TaskNotFoundError('exam')
  return exam
}

/** Once anyone has started, the questions stay as they are: answers are kept by position. */
async function unlocked(repo: MonthlyExamRepository, id: string) {
  const exam = await mustFind(repo, id)
  if (exam.starts > 0) throw new TaskConflictError('students have started this exam, so its questions are locked')
  return exam
}

// ── students ─────────────────────────────────────────────────────────────────

export interface MonthlyCard {
  exam: MonthlyExamSummary
  status: MonthlyStatus
  score: { score: number; total: number } | null
}

/**
 * What the Tasks page and Home show: for each subject, the exam to sit next (or the last one) and where
 * this person stands on it. An exam staff have not opened is not there at all.
 */
export async function getMonthlyCards(repo: MonthlyExamRepository, appUserId: string | null, today: string): Promise<Partial<Record<ExamSubject, MonthlyCard>>> {
  const [exams, mine] = await Promise.all([repo.list(), appUserId ? repo.listMine(appUserId) : []])
  const own = new Map(mine.map((m) => [m.examId, m]))
  const cards: Partial<Record<ExamSubject, MonthlyCard>> = {}
  for (const subject of EXAM_SUBJECTS) {
    const visible = exams.filter((e) => e.subject === subject && (e.published || own.has(e.id)))
    const exam = currentMonthlyExam(visible, today, (e) => (own.get(e.id)?.total ?? null) !== null)
    if (!exam) continue
    const o = own.get(exam.id)
    const score = o && o.score !== null && o.total !== null ? { score: o.score, total: o.total } : null
    cards[subject] = { exam, status: monthlyStatus(exam, today, !!o, !!score), score }
  }
  return cards
}

/** One person's marks in the monthly exams, by subject, oldest month first. */
export async function getMonthlyScores(repo: MonthlyExamRepository, appUserId: string): Promise<{ subject: ExamSubject; month: string; score: number; total: number }[]> {
  const [exams, mine] = await Promise.all([repo.list(), repo.listMine(appUserId)])
  return mine
    .flatMap((m) => {
      const exam = exams.find((e) => e.id === m.examId)
      return exam && m.score !== null && m.total ? [{ subject: exam.subject, month: exam.month, score: m.score, total: m.total }] : []
    })
    .sort((a, b) => a.month.localeCompare(b.month))
}

export type MonthlyExamView =
  | { state: 'upcoming' | 'missed' | 'not_ready' | 'ready'; exam: MonthlyExamSummary }
  | { state: 'running'; exam: MonthlyExamSummary; questions: ExamQuestionView[]; secondsLeft: number }
  | { state: 'done'; exam: MonthlyExamSummary; result: TaskExamResult }

/** Questions leave the server only once the student has started, and the answers only after handing in. */
export async function getMonthlyExam(repo: MonthlyExamRepository, id: string, appUserId: string, now: Date): Promise<MonthlyExamView> {
  const exam = await mustFind(repo, id)
  const [questions, startedAt, attempt] = await Promise.all([repo.listQuestions(id), repo.findStart(id, appUserId), repo.findAttempt(id, appUserId)])
  if (attempt) return { state: 'done', exam, result: resultOf(questions, attempt) }
  const status = monthlyStatus(exam, dateInIst(now), !!startedAt, false)
  if (status === 'upcoming' || status === 'missed') return { state: status, exam }
  if (questions.length === 0 || (!exam.published && !startedAt)) return { state: 'not_ready', exam }
  if (!startedAt) return { state: 'ready', exam }
  return { state: 'running', exam, questions: questions.map(askedView), secondsLeft: secondsLeft(startedAt, exam.durationMinutes, now) }
}

export async function startMonthlyExam(repo: MonthlyExamRepository, id: string, appUserId: string, now: Date): Promise<void> {
  const view = await getMonthlyExam(repo, id, appUserId, now)
  if (view.state === 'running') return
  if (view.state !== 'ready') throw new TaskValidationError(view.state === 'done' ? 'you have already sat this exam' : 'this exam is not open')
  await repo.startExam(id, appUserId)
}

export async function submitMonthlyExam(repo: MonthlyExamRepository, id: string, appUserId: string, answers: unknown, now: Date): Promise<TaskExamResult> {
  const exam = await mustFind(repo, id)
  const [questions, startedAt, attempt] = await Promise.all([repo.listQuestions(id), repo.findStart(id, appUserId), repo.findAttempt(id, appUserId)])
  if (attempt) throw new TaskConflictError('you have already sat this exam')
  if (!startedAt) throw new TaskValidationError('start the exam first')
  if (!Array.isArray(answers)) throw new TaskValidationError('answers are missing')
  // Same rule as the weekly exam: answers arriving after the limit (plus a short grace) do not count.
  const overTime = secondsLeft(startedAt, exam.durationMinutes + SUBMIT_GRACE_SECONDS / 60, now) === 0
  const clean = questions.map((_, i) => {
    const a = overTime ? null : answers[i]
    return typeof a === 'number' && Number.isInteger(a) ? a : null
  })
  const marked = scoreAttempt(questions, clean)
  await repo.saveAttempt({ examId: id, appUserId, score: marked.score, total: marked.total, correct: marked.correct, wrong: marked.wrong, answers: clean })
  return resultOf(questions, { answers: clean })
}

// ── staff ────────────────────────────────────────────────────────────────────

export interface StaffMonthlyExam {
  exam: MonthlyExamSummary
  materials: MonthlyMaterialRow[]
  questions: MonthlyQuestionRow[]
  results: MonthlyResultRow[]
}

export async function getStaffMonthlyExam(repo: MonthlyExamRepository, id: string): Promise<StaffMonthlyExam> {
  const exam = await mustFind(repo, id)
  const [materials, questions, results] = await Promise.all([repo.listMaterials(id), repo.listQuestions(id), repo.listResults(id)])
  return { exam, materials, questions, results }
}

/**
 * A subject's exams for staff, newest month first. This month's and next month's are always there: nobody
 * sets a month up, they only fill it.
 */
export async function listSubjectExams(repo: MonthlyExamRepository, subject: ExamSubject, today: string): Promise<MonthlyExamSummary[]> {
  const month = monthOf(today)
  const have = (await repo.list()).filter((e) => e.subject === subject)
  const missing = [month, addMonths(month, 1)].filter((m) => !have.some((e) => e.month === m))
  const made = await Promise.all(missing.map((m) => repo.ensure(defaultMonthlyExam(subject, m))))
  return [...have, ...made].sort((a, b) => b.month.localeCompare(a.month))
}

/** Changes an exam's dates and time limit. */
export async function updateMonthlyExam(repo: MonthlyExamRepository, id: string, input: Parameters<typeof normalizeMonthlyExam>[1]): Promise<MonthlyExamSummary> {
  const exam = await mustFind(repo, id)
  await repo.update(id, normalizeMonthlyExam(exam.month, input))
  return exam
}

/** Opens an exam to students, or takes it back while nobody has started. */
export async function publishMonthlyExam(repo: MonthlyExamRepository, id: string, open: boolean, today: string): Promise<MonthlyExamSummary> {
  const exam = await mustFind(repo, id)
  if (open && exam.questions === 0) throw new TaskValidationError('add the questions first')
  if (open && exam.closesOn < today) throw new TaskValidationError('its last day has passed. Change the dates first')
  if (!open && exam.starts > 0) throw new TaskConflictError('students have started this exam, so it stays open')
  await repo.update(id, { published: open })
  return exam
}

export async function addMonthlyMaterial(
  repo: MonthlyExamRepository,
  id: string,
  input: { storageKey: string; title?: string; filename?: string; contentType: string; bytes: number },
): Promise<MonthlyMaterialRow> {
  await mustFind(repo, id)
  if (!input.storageKey.startsWith(monthlyMaterialFolder(id) + '/')) throw new TaskValidationError('that upload does not belong to this month')
  const filename = (input.filename ?? '').trim().slice(0, 200) || 'file'
  const title = (input.title ?? '').trim().slice(0, 200) || filename.replace(/\.[a-z0-9]{1,5}$/i, '') || filename
  return repo.addMaterial({ examId: id, title, filename, storageKey: input.storageKey, contentType: input.contentType, bytes: input.bytes })
}

export async function removeMonthlyMaterial(repo: MonthlyExamRepository, materialId: string): Promise<MonthlyMaterialRow> {
  const m = await repo.findMaterial(materialId)
  if (!m) throw new TaskNotFoundError('file')
  await repo.deleteMaterial(m.id)
  return m
}

function cleanQuestion(input: Parameters<typeof normalizeNewQuestion>[0]) {
  try {
    return normalizeNewQuestion(input)
  } catch (e) {
    throw new TaskValidationError(e instanceof Error ? e.message : 'check the question')
  }
}

export async function addMonthlyQuestion(repo: MonthlyExamRepository, id: string, input: Parameters<typeof normalizeNewQuestion>[0]): Promise<void> {
  const exam = await unlocked(repo, id)
  if (exam.questions >= MONTHLY_QUESTIONS) throw new TaskValidationError(`this exam already has its ${MONTHLY_QUESTIONS} questions`)
  await repo.addQuestions(id, [cleanQuestion(input)])
}

export async function updateMonthlyQuestion(repo: MonthlyExamRepository, id: string, questionId: string, input: Parameters<typeof normalizeNewQuestion>[0]): Promise<void> {
  await unlocked(repo, id)
  if (!(await repo.updateQuestion(id, questionId, cleanQuestion(input)))) throw new TaskNotFoundError('question')
}

export async function deleteMonthlyQuestion(repo: MonthlyExamRepository, id: string, questionId: string): Promise<void> {
  await unlocked(repo, id)
  if (!(await repo.deleteQuestion(id, questionId))) throw new TaskNotFoundError('question')
}

/** Empties an exam (the wrong paper was uploaded) and closes it to students until it is filled again. */
export async function clearMonthlyQuestions(repo: MonthlyExamRepository, id: string): Promise<{ exam: MonthlyExamSummary; removed: number }> {
  const exam = await unlocked(repo, id)
  await repo.update(id, { published: false })
  return { exam, removed: await repo.clearQuestions(id) }
}

type PaperTarget = { label: string; existingTexts: string[]; existing: { text: string; options: string[] }[]; room: number }

/**
 * A question paper was uploaded: `read` turns it into MCQs (the AI, behind a port). Nothing is saved: they are
 * shown to be checked, and saveMonthlyPaper puts them in.
 */
export async function readMonthlyPaper(
  repo: MonthlyExamRepository,
  id: string,
  storageKey: string,
  read: (target: PaperTarget) => Promise<{ questions: NewMonthlyQuestion[]; skipped: number; leftOut?: LeftOut[] }>,
): Promise<{ exam: MonthlyExamSummary; questions: NewMonthlyQuestion[]; skipped: number; leftOut: LeftOut[] }> {
  const exam = await unlocked(repo, id)
  if (!storageKey.startsWith(monthlyPaperFolder(id) + '/')) throw new TaskValidationError('that upload does not belong to this exam')
  const existing = await repo.listQuestions(id)
  const { questions, skipped, leftOut = [] } = await read({ label: `Monthly ${SUBJECT_NAME[exam.subject].toLowerCase()} exam`, existingTexts: existing.map((q) => q.text), existing: bothWordings(existing), room: MONTHLY_QUESTIONS - existing.length })
  return { exam, questions, skipped, leftOut }
}

/** Save on the questions read from a paper, as the director left them. */
export async function saveMonthlyPaper(repo: MonthlyExamRepository, id: string, storageKey: string, input: unknown): Promise<{ exam: MonthlyExamSummary; added: number; leftOut: LeftOut[] }> {
  const { exam, questions, leftOut } = await readMonthlyPaper(repo, id, storageKey, async ({ existing, room }) => checkedQuestions(input, { existingQuestions: existing, room }))
  await repo.addQuestions(id, questions)
  return { exam, added: questions.length, leftOut }
}
