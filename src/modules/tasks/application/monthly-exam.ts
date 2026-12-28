/** Use-cases for the monthly current affairs exam and its notes. */
import type { LeftOut } from '@/modules/exam-papers/domain/paper-reading'
import { normalizeNewQuestion, scoreAttempt } from '@/modules/tests/domain/mock-test'
import { SUBMIT_GRACE_SECONDS, TaskConflictError, TaskNotFoundError, TaskValidationError, dateInIst, secondsLeft } from '../domain/task'
import { currentMonthlyExam, monthlyStatus, normalizeMonthlyExam, type MonthlyStatus } from '../domain/monthly-exam'
import type { MonthlyExamRepository, MonthlyExamSummary, MonthlyMaterialRow, MonthlyQuestionRow, MonthlyResultRow } from './ports'
import { MAX_EXAM_QUESTIONS, resultOf, type ExamQuestionView, type TaskExamResult } from './use-cases'

/** Where a month's files live in the bucket. */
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

/** What the Tasks page shows: the next exam (or the last one) and where this person stands on it. */
export async function getMonthlyCard(repo: MonthlyExamRepository, appUserId: string | null, today: string): Promise<MonthlyCard | null> {
  const exam = currentMonthlyExam(await repo.list(), today)
  if (!exam) return null
  const [started, attempt] = appUserId ? await Promise.all([repo.findStart(exam.id, appUserId), repo.findAttempt(exam.id, appUserId)]) : [null, null]
  return { exam, status: monthlyStatus(exam, today, !!started, !!attempt), score: attempt ? { score: attempt.score, total: attempt.total } : null }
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
  if (questions.length === 0) return { state: 'not_ready', exam }
  if (!startedAt) return { state: 'ready', exam }
  return { state: 'running', exam, questions: questions.map((q) => ({ id: q.id, text: q.text, options: q.options })), secondsLeft: secondsLeft(startedAt, exam.durationMinutes, now) }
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

export function saveMonthlyExam(repo: MonthlyExamRepository, input: Parameters<typeof normalizeMonthlyExam>[0]) {
  return repo.save(normalizeMonthlyExam(input))
}

/** Removes a month set up by mistake; returns the files to delete. Not once anyone has started it. */
export async function deleteMonthlyExam(repo: MonthlyExamRepository, id: string): Promise<{ month: string; keys: string[] }> {
  const exam = await mustFind(repo, id)
  if (exam.starts > 0) throw new TaskConflictError('students have started this exam, so it cannot be removed')
  const keys = (await repo.listMaterials(id)).map((m) => m.storageKey)
  await repo.delete(id)
  return { month: exam.month, keys }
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

export async function addMonthlyQuestion(repo: MonthlyExamRepository, id: string, input: Parameters<typeof normalizeNewQuestion>[0]) {
  const exam = await unlocked(repo, id)
  if (exam.questions >= MAX_EXAM_QUESTIONS) throw new TaskValidationError('this exam already has as many questions as it can hold')
  let q
  try {
    q = normalizeNewQuestion(input)
  } catch (e) {
    throw new TaskValidationError(e instanceof Error ? e.message : 'check the question')
  }
  return repo.addQuestion(id, q)
}

export async function deleteMonthlyQuestion(repo: MonthlyExamRepository, id: string, questionId: string): Promise<void> {
  await unlocked(repo, id)
  if (!(await repo.deleteQuestion(id, questionId))) throw new TaskNotFoundError('question')
}

/** A question paper was uploaded: `read` turns it into MCQs (the AI, behind a port) and they are added. */
export async function importMonthlyQuestions(
  repo: MonthlyExamRepository,
  id: string,
  storageKey: string,
  read: (target: { label: string; existingTexts: string[]; existing: { text: string; options: string[] }[]; room: number }) => Promise<{ questions: { text: string; options: string[]; correctIndex: number; explanation: string | null }[]; skipped: number; leftOut?: LeftOut[] }>,
): Promise<{ added: number; skipped: number; leftOut: LeftOut[] }> {
  await unlocked(repo, id)
  if (!storageKey.startsWith(monthlyPaperFolder(id) + '/')) throw new TaskValidationError('that upload does not belong to this exam')
  const existing = await repo.listQuestions(id)
  const { questions, skipped, leftOut = [] } = await read({ label: 'Monthly current affairs exam', existingTexts: existing.map((q) => q.text), existing, room: MAX_EXAM_QUESTIONS - existing.length })
  // Reading takes a while: a student may have started in the meantime.
  await unlocked(repo, id)
  for (const q of questions) await repo.addQuestion(id, q)
  return { added: questions.length, skipped, leftOut }
}
