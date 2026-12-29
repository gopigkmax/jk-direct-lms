import { checkedQuestions, type LeftOut } from '@/modules/exam-papers/domain/paper-reading'
import { normalizeNewQuestion, scoreAttempt } from '@/modules/tests/domain/mock-test'
import type { MlText } from '@/modules/mentorship/domain/bilingual'
import { bothWordings, mlOf } from './translate-questions'
import type { PersonRef, SecondLanguage, StoredTaskFile, TaskPaperRow, TaskQuestionRow, TaskRepository, TaskWithWeek, WeekWithTasks } from './ports'
import {
  SUBMIT_GRACE_SECONDS,
  TASK_KIND_INFO,
  TaskConflictError,
  TaskNotFoundError,
  TaskValidationError,
  addDays,
  dateInIst,
  daysBetween,
  defaultWeekTasks,
  isExamKind,
  isHandedIn,
  isTaskForJoiner,
  markOf,
  normalizeRemark,
  normalizeTaskEdit,
  secondsLeft,
  taskCounts,
  taskStatus,
  weekStartOf,
  type TaskAttemptEntity,
  type TaskFileEntity,
  type TaskMark,
  type TaskReviewEntity,
  type TaskStatus,
  type WeeklyTaskEntity,
} from '../domain/task'

// ── where one student stands on one task ─────────────────────────────────────

interface StudentData {
  files: TaskFileEntity[]
  reviews: TaskReviewEntity[]
  starts: { taskId: string; appUserId: string; startedAt: Date }[]
  attempts: TaskAttemptEntity[]
  /** Questions per exam. */
  questions: Map<string, number>
}

export interface TaskProgress {
  status: TaskStatus
  fileCount: number
  review: { status: 'checked' | 'redo'; remark: string | null } | null
  score: { score: number; total: number } | null
}

function progressOf(task: WeeklyTaskEntity, appUserId: string, data: StudentData, today: string): TaskProgress {
  const files = data.files.filter((f) => f.taskId === task.id && f.appUserId === appUserId)
  const review = data.reviews.find((r) => r.taskId === task.id && r.appUserId === appUserId) ?? null
  const attempt = data.attempts.find((a) => a.taskId === task.id && a.appUserId === appUserId) ?? null
  const started = data.starts.some((s) => s.taskId === task.id && s.appUserId === appUserId)
  const first = files[0]
  const status = taskStatus({
    task,
    today,
    firstUploadOn: first ? dateInIst(first.createdAt) : null,
    uploadedAfterRedo: review?.status === 'redo' && files.some((f) => f.createdAt > review.reviewedAt),
    review,
    hasQuestions: taskCounts(task, data.questions.get(task.id) ?? 0),
    examStarted: started,
    examSubmitted: !!attempt,
  })
  return {
    status,
    fileCount: files.length,
    review: review ? { status: review.status, remark: review.remark } : null,
    score: attempt ? { score: attempt.score, total: attempt.total } : null,
  }
}

async function loadData(repo: TaskRepository, taskIds: string[], appUserId?: string): Promise<StudentData> {
  if (taskIds.length === 0) return { files: [], reviews: [], starts: [], attempts: [], questions: new Map() }
  const [files, reviews, starts, attempts, questions] = await Promise.all([
    repo.listFiles(taskIds, appUserId),
    repo.listReviews(taskIds, appUserId),
    repo.listStarts(taskIds, appUserId),
    repo.listAttempts(taskIds, appUserId),
    repo.countQuestions(taskIds),
  ])
  return { files, reviews, starts, attempts, questions }
}

// ── the week board ───────────────────────────────────────────────────────────

/** Past weeks shown on the board, besides this week and next. */
export const BOARD_PAST_WEEKS = 8

/**
 * Weeks run by themselves: nobody sets one up. Every week from the first one the app ever had up to
 * NEXT week exists with its four standard tasks (on their default days), live for students. Staff
 * only change a task's dates, note or exam questions. Returns the board's weeks, oldest first.
 */
export async function ensureWeeks(repo: TaskRepository, today: string): Promise<WeekWithTasks[]> {
  const thisMonday = weekStartOf(today)
  const nextMonday = addDays(thisMonday, 7)
  const existing = await repo.listWeeks({ includeDrafts: true })
  const have = new Set(existing.map((w) => w.startsOn))
  const oldest = existing.reduce((min, w) => (w.startsOn < min ? w.startsOn : min), thisMonday)
  // Fill gaps back to the first week ever, but never more than the board shows.
  const floor = addDays(thisMonday, -7 * BOARD_PAST_WEEKS)
  let created = false
  for (let d = oldest < floor ? floor : oldest; d <= nextMonday; d = addDays(d, 7)) {
    if (have.has(d)) continue
    try {
      await repo.createWeek(d, defaultWeekTasks(d))
      created = true
    } catch (e) {
      if (!(e instanceof TaskConflictError)) throw e // someone else created it a moment ago
    }
  }
  const weeks = created ? await repo.listWeeks({ includeDrafts: true }) : existing
  return weeks
    .filter((w) => w.startsOn >= floor && w.startsOn <= nextMonday)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
}

export type WeekTag = 'past' | 'this' | 'next'
const tagOf = (startsOn: string, today: string): WeekTag => {
  const thisMonday = weekStartOf(today)
  return startsOn === thisMonday ? 'this' : startsOn > thisMonday ? 'next' : 'past'
}

export interface StudentBoardWeek {
  week: WeekWithTasks
  tag: WeekTag
  cards: { task: WeeklyTaskEntity; progress: TaskProgress; mark: TaskMark; /** False for an exam with no questions: shown, but in no total. */ counts: boolean }[]
  done: number
  /** The tasks that count. */
  total: number
}

/**
 * A student's board: one entry per week (oldest first) with each task's progress and its circle
 * (tick / cross / open). Weeks that ended before the student joined are left out, and so are tasks of
 * the joining week that were already due before they arrived: a new student never starts on "missed".
 */
export async function getStudentBoard(repo: TaskRepository, appUserId: string, today: string, joinedOn: string | null): Promise<StudentBoardWeek[]> {
  const joinedMonday = joinedOn ? weekStartOf(joinedOn) : null
  const weeks = (await ensureWeeks(repo, today)).filter((w) => w.published && (!joinedMonday || w.startsOn >= joinedMonday))
  const data = await loadData(repo, weeks.flatMap((w) => w.tasks.map((t) => t.id)), appUserId)
  return weeks.map((week) => {
    const cards = week.tasks.filter((task) => isTaskForJoiner(task, joinedOn)).map((task) => {
      const progress = progressOf(task, appUserId, data, today)
      return { task, progress, mark: markOf(progress.status), counts: taskCounts(task, data.questions.get(task.id) ?? 0) }
    })
    return { week, tag: tagOf(week.startsOn, today), cards, done: cards.filter((c) => c.mark === 'done').length, total: cards.filter((c) => c.counts).length }
  })
}

// ── student: one task ────────────────────────────────────────────────────────

async function visibleTask(repo: TaskRepository, taskId: string, canManage: boolean): Promise<TaskWithWeek> {
  const task = await repo.findTask(taskId)
  if (!task || (!task.week.published && !canManage)) throw new TaskNotFoundError('task')
  return task
}

export interface StudentTaskDetail {
  task: TaskWithWeek
  progress: TaskProgress
  files: TaskFileEntity[]
}

export async function getStudentTask(repo: TaskRepository, taskId: string, appUserId: string, today: string): Promise<StudentTaskDetail> {
  const task = await visibleTask(repo, taskId, false)
  const data = await loadData(repo, [task.id], appUserId)
  return { task, progress: progressOf(task, appUserId, data, today), files: data.files }
}

// ── uploads ──────────────────────────────────────────────────────────────────

/** Checks a student may hand in a file for this task now, and where it goes in the bucket. */
export async function prepareTaskUpload(repo: TaskRepository, taskId: string, appUserId: string, today: string): Promise<{ folder: string }> {
  const task = await visibleTask(repo, taskId, false)
  if (TASK_KIND_INFO[task.kind].mode !== 'upload') throw new TaskValidationError('this task is an exam, not an upload')
  if (daysBetween(today, task.opensOn) > 0) throw new TaskValidationError('this task has not opened yet')
  const [review] = await repo.listReviews([task.id], appUserId)
  if (review?.status === 'checked') throw new TaskValidationError('your teacher has already checked this paper')
  return { folder: `tasks/${task.id}/${appUserId}` }
}

export async function registerTaskFile(
  repo: TaskRepository,
  taskId: string,
  appUserId: string,
  input: { storageKey: string; filename?: string; contentType?: string; bytes: number; pageCount?: number },
  today: string,
): Promise<TaskFileEntity> {
  const { folder } = await prepareTaskUpload(repo, taskId, appUserId, today)
  if (!input.storageKey.startsWith(folder + '/')) throw new TaskValidationError('that upload does not belong here')
  const filename = (input.filename ?? 'file').trim().slice(0, 200) || 'file'
  const contentType = (input.contentType ?? '').trim().slice(0, 100) || 'application/octet-stream'
  const pageCount = Math.max(1, Math.min(300, Math.round(input.pageCount ?? 1)))
  return repo.addFile({ taskId, appUserId, storageKey: input.storageKey, filename, contentType, bytes: input.bytes, pageCount })
}

/** A student takes back a file they uploaded, until the teacher has checked the paper. Returns the storage key to remove. */
export async function removeMyFile(repo: TaskRepository, fileId: string, appUserId: string): Promise<string> {
  const file = await repo.findFile(fileId)
  if (!file || file.appUserId !== appUserId) throw new TaskNotFoundError('file')
  const [review] = await repo.listReviews([file.taskId], appUserId)
  if (review?.status === 'checked') throw new TaskValidationError('your teacher has already checked this paper')
  await repo.deleteFile(file.id)
  return file.storageKey
}

/** May this person view this file? Staff: any. Students: their own. */
export async function authoriseTaskFile(repo: TaskRepository, fileId: string, who: { appUserId: string | null; canManage: boolean }): Promise<StoredTaskFile> {
  const file = await repo.findFile(fileId)
  if (!file) throw new TaskNotFoundError('file')
  if (who.canManage || (who.appUserId && file.appUserId === who.appUserId)) return file
  throw new TaskNotFoundError('file')
}

// ── exam ─────────────────────────────────────────────────────────────────────

export interface ExamQuestionView {
  id: string
  text: string
  options: string[]
  /** The same question in Malayalam, options in the same order. */
  ml?: MlText
}

/** A question as it is asked: no right answer, no explanation. */
export function askedView(q: Pick<TaskQuestionRow, 'id' | 'text' | 'options'> & Partial<SecondLanguage>): ExamQuestionView {
  const ml = mlOf(q)
  return { id: q.id, text: q.text, options: q.options, ...(ml && { ml: { ...ml, explanation: null } }) }
}

export interface TaskExamResult {
  score: number
  total: number
  correct: number
  wrong: number
  unanswered: number
  review: { text: string; options: string[]; correctIndex: number; chosen: number | null; explanation: string | null; ml?: MlText }[]
}

export function resultOf(questions: (Pick<TaskQuestionRow, 'text' | 'options' | 'correctIndex' | 'explanation'> & Partial<SecondLanguage>)[], attempt: Pick<TaskAttemptEntity, 'answers'>): TaskExamResult {
  const marked = scoreAttempt(questions, attempt.answers)
  return {
    ...marked,
    review: questions.map((q, i) => {
      const a = attempt.answers[i]
      const ml = mlOf(q)
      return { text: q.text, options: q.options, correctIndex: q.correctIndex, chosen: typeof a === 'number' ? a : null, explanation: q.explanation, ...(ml && { ml }) }
    }),
  }
}

export type StudentExamView =
  | { state: 'upcoming' | 'missed' | 'not_ready'; task: TaskWithWeek; questionCount: number }
  | { state: 'ready'; task: TaskWithWeek; questionCount: number }
  | { state: 'running'; task: TaskWithWeek; questions: ExamQuestionView[]; secondsLeft: number }
  | { state: 'done'; task: TaskWithWeek; result: TaskExamResult }

function examTask(task: TaskWithWeek) {
  if (!isExamKind(task.kind)) throw new TaskValidationError('this task is not an exam')
  return task
}

export async function getStudentExam(repo: TaskRepository, taskId: string, appUserId: string, now: Date): Promise<StudentExamView> {
  const task = examTask(await visibleTask(repo, taskId, false))
  const today = dateInIst(now)
  const [questions, starts, attempts] = await Promise.all([repo.listQuestions(task.id), repo.listStarts([task.id], appUserId), repo.listAttempts([task.id], appUserId)])
  if (attempts[0]) return { state: 'done', task, result: resultOf(questions, attempts[0]) }
  const status = taskStatus({ task, today, hasQuestions: questions.length > 0, examStarted: starts.length > 0 })
  if (status === 'upcoming' || status === 'missed') return { state: status, task, questionCount: questions.length }
  if (status === 'no_questions') return { state: 'not_ready', task, questionCount: 0 }
  if (!starts[0]) return { state: 'ready', task, questionCount: questions.length }
  return {
    state: 'running',
    task,
    questions: questions.map(askedView),
    secondsLeft: secondsLeft(starts[0].startedAt, task.durationMinutes ?? 30, now),
  }
}

export async function startTaskExam(repo: TaskRepository, taskId: string, appUserId: string, now: Date): Promise<void> {
  const view = await getStudentExam(repo, taskId, appUserId, now)
  if (view.state === 'running') return
  if (view.state !== 'ready') throw new TaskValidationError(view.state === 'done' ? 'you have already sat this exam' : 'this exam is not open')
  await repo.startExam(taskId, appUserId)
}

export async function submitTaskExam(repo: TaskRepository, taskId: string, appUserId: string, answers: unknown, now: Date): Promise<TaskExamResult> {
  const task = examTask(await visibleTask(repo, taskId, false))
  const [questions, starts, attempts] = await Promise.all([repo.listQuestions(task.id), repo.listStarts([task.id], appUserId), repo.listAttempts([task.id], appUserId)])
  if (attempts[0]) throw new TaskConflictError('you have already sat this exam')
  if (!starts[0]) throw new TaskValidationError('start the exam first')
  if (!Array.isArray(answers)) throw new TaskValidationError('answers are missing')
  // The browser submits by itself when the timer hits zero. Answers that arrive later than the time
  // limit plus a short grace (a clock changed in the browser, a tab left and reopened) do not count.
  const overTime = secondsLeft(starts[0].startedAt, (task.durationMinutes ?? 30) + SUBMIT_GRACE_SECONDS / 60, now) === 0
  const clean = questions.map((_, i) => {
    const a = overTime ? null : answers[i]
    return typeof a === 'number' && Number.isInteger(a) ? a : null
  })
  const marked = scoreAttempt(questions, clean)
  await repo.saveAttempt({ taskId: task.id, appUserId, score: marked.score, total: marked.total, correct: marked.correct, wrong: marked.wrong, answers: clean })
  return resultOf(questions, { answers: clean })
}

// ── staff ────────────────────────────────────────────────────────────────────

export interface StaffTaskSummary {
  task: WeeklyTaskEntity
  students: number
  handedIn: number
  /** Uploads waiting for the teacher to check. */
  toCheck: number
  questionCount: number | null
  /** False for an exam with no questions: shown, but in no total. */
  counts: boolean
  averagePercent: number | null
}

export interface StaffBoardWeek {
  week: WeekWithTasks
  tag: WeekTag
  summaries: StaffTaskSummary[]
  /** Over the tasks that count: hand-ins, how many there could be, and the number of tasks. */
  handedIn: number
  expected: number
  total: number
}

/** The whole class, week by week (oldest first): per task, how many handed in and how many wait to be checked. */
export async function getStaffBoard(
  repo: TaskRepository,
  today: string,
): Promise<{ weeks: StaffBoardWeek[]; students: PersonRef[]; /** This week: how many tasks each student (by app_user id) has handed in. */ thisWeekByStudent: Record<string, number> }> {
  const weeks = await ensureWeeks(repo, today)
  const ids = weeks.flatMap((w) => w.tasks.map((t) => t.id))
  const [students, data] = await Promise.all([repo.listStudents(), loadData(repo, ids)])
  const thisWeek = weeks.find((w) => tagOf(w.startsOn, today) === 'this')
  const thisWeekByStudent = Object.fromEntries(students.map((s) => [s.id, thisWeek ? thisWeek.tasks.filter((t) => isHandedIn(progressOf(t, s.id, data, today).status)).length : 0]))
  return {
    thisWeekByStudent,
    students,
    weeks: weeks.map((week) => {
      const summaries = week.tasks.map((task): StaffTaskSummary => {
        const rows = students.map((s) => progressOf(task, s.id, data, today))
        const scored = rows.flatMap((r) => (r.score && r.score.total > 0 ? [(r.score.score / r.score.total) * 100] : []))
        const questions = data.questions.get(task.id) ?? 0
        return {
          task,
          students: students.length,
          handedIn: rows.filter((r) => isHandedIn(r.status)).length,
          toCheck: rows.filter((r) => r.status === 'submitted' || r.status === 'late').length,
          questionCount: isExamKind(task.kind) ? questions : null,
          counts: taskCounts(task, questions),
          averagePercent: scored.length ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length) : null,
        }
      })
      const counted = summaries.filter((s) => s.counts)
      return {
        week,
        tag: tagOf(week.startsOn, today),
        summaries,
        handedIn: counted.reduce((n, s) => n + s.handedIn, 0),
        expected: counted.length * students.length,
        total: counted.length,
      }
    }),
  }
}

/** One student's handed-in work over the board's weeks (this week and the past ones), for points. */
export interface TaskTally {
  onTime: number
  late: number
  /** Weekly exam scores, 0–100 each. */
  examPcts: number[]
}

/**
 * Every student's tally over the weeks on the board (next week left out: nothing is due yet). With `before`, only
 * work sent in before that date counts: the tally as it stood then.
 */
export async function getTaskTallies(repo: TaskRepository, today: string, before?: string): Promise<{ students: PersonRef[]; tallies: Record<string, TaskTally> }> {
  const weeks = (await ensureWeeks(repo, today)).filter((w) => tagOf(w.startsOn, today) !== 'next')
  const tasks = weeks.flatMap((w) => w.tasks)
  const [students, all] = await Promise.all([repo.listStudents(), loadData(repo, tasks.map((t) => t.id))])
  const earlier = (at: Date) => !before || dateInIst(at) < before
  const data: StudentData = { ...all, files: all.files.filter((f) => earlier(f.createdAt)), reviews: all.reviews.filter((r) => earlier(r.reviewedAt)), attempts: all.attempts.filter((a) => earlier(a.createdAt)) }
  const tallies: Record<string, TaskTally> = {}
  for (const s of students) {
    const t: TaskTally = { onTime: 0, late: 0, examPcts: [] }
    for (const task of tasks) {
      const p = progressOf(task, s.id, data, today)
      if (p.status === 'late') t.late += 1
      else if (isHandedIn(p.status)) t.onTime += 1
      if (isExamKind(task.kind) && p.score && p.score.total > 0) t.examPcts.push((p.score.score / p.score.total) * 100)
    }
    tallies[s.id] = t
  }
  return { students, tallies }
}

/** When a person joined (IST date), so their board starts at the week they arrived. */
export async function joinedOn(repo: TaskRepository, appUserId: string): Promise<string | null> {
  const at = await repo.personSince(appUserId)
  return at ? dateInIst(at) : null
}

export interface StaffTaskRow {
  person: PersonRef
  progress: TaskProgress
}

export async function getStaffTask(repo: TaskRepository, taskId: string, today: string): Promise<{ task: TaskWithWeek; rows: StaffTaskRow[]; questions: TaskQuestionRow[]; papers: TaskPaperRow[] }> {
  const task = await visibleTask(repo, taskId, true)
  const [students, data, questions, papers] = await Promise.all([repo.listStudents(), loadData(repo, [task.id]), repo.listQuestions(task.id), repo.listPapers(task.id)])
  // People who handed something in but are no longer counted as students still show up.
  const extra = [...new Set([...data.files, ...data.attempts].map((x) => x.appUserId))].filter((id) => !students.some((s) => s.id === id))
  const others = (await Promise.all(extra.map((id) => repo.findPerson(id)))).filter((p): p is PersonRef => !!p)
  const order: Record<TaskStatus, number> = { submitted: 0, late: 0, in_progress: 1, redo: 2, open: 3, due_today: 3, overdue: 3, upcoming: 4, no_questions: 4, missed: 5, done: 6 }
  const rows = [...students, ...others]
    .map((person) => ({ person, progress: progressOf(task, person.id, data, today) }))
    .sort((a, b) => order[a.progress.status] - order[b.progress.status] || (a.person.name ?? a.person.email).localeCompare(b.person.name ?? b.person.email))
  return { task, rows, questions, papers }
}

export async function getSubmissionForReview(repo: TaskRepository, taskId: string, appUserId: string, today: string) {
  const task = await visibleTask(repo, taskId, true)
  const person = await repo.findPerson(appUserId)
  if (!person) throw new TaskNotFoundError('student')
  const data = await loadData(repo, [task.id], appUserId)
  return { task, person, files: data.files, progress: progressOf(task, appUserId, data, today) }
}

export async function updateTask(repo: TaskRepository, taskId: string, input: Record<string, unknown>): Promise<TaskWithWeek> {
  const task = await visibleTask(repo, taskId, true)
  await repo.updateTask(task.id, normalizeTaskEdit(task, task.week.startsOn, input))
  return task
}

export async function reviewSubmission(
  repo: TaskRepository,
  taskId: string,
  input: { appUserId?: unknown; status?: unknown; remark?: unknown },
  reviewerId: string | null,
): Promise<{ task: TaskWithWeek; person: PersonRef; status: 'checked' | 'redo' }> {
  const task = await visibleTask(repo, taskId, true)
  if (TASK_KIND_INFO[task.kind].mode !== 'upload') throw new TaskValidationError('exams are marked automatically')
  if (input.status !== 'checked' && input.status !== 'redo') throw new TaskValidationError('choose checked or redo')
  const person = typeof input.appUserId === 'string' ? await repo.findPerson(input.appUserId) : null
  if (!person) throw new TaskNotFoundError('student')
  const files = await repo.listFiles([task.id], person.id)
  if (files.length === 0) throw new TaskValidationError('nothing has been handed in yet')
  await repo.saveReview({ taskId: task.id, appUserId: person.id, status: input.status, remark: normalizeRemark(input.remark), reviewedById: reviewerId })
  return { task, person, status: input.status }
}

/** Answers are marked by position, so the questions must not change once anyone has started the exam. */
async function assertQuestionsUnlocked(repo: TaskRepository, taskId: string): Promise<void> {
  const [starts, attempts] = await Promise.all([repo.listStarts([taskId]), repo.listAttempts([taskId])])
  if (starts.length > 0 || attempts.length > 0) throw new TaskConflictError('students have already started this exam, so its questions are locked')
}

/** Questions added after the closing day would make a class that never had an exam miss it. */
function assertNotClosed(task: TaskWithWeek, today: string): void {
  if (daysBetween(task.dueOn, today) > 0) throw new TaskValidationError('this exam has closed. Move its closing date first, then add the questions')
}

export async function addExamQuestion(repo: TaskRepository, taskId: string, input: Parameters<typeof normalizeNewQuestion>[0], today: string): Promise<TaskQuestionRow> {
  const task = examTask(await visibleTask(repo, taskId, true))
  assertNotClosed(task, today)
  await assertQuestionsUnlocked(repo, task.id)
  return repo.addQuestion(task.id, cleanQuestion(input))
}

function cleanQuestion(input: Parameters<typeof normalizeNewQuestion>[0]) {
  try {
    return normalizeNewQuestion(input)
  } catch (e) {
    throw new TaskValidationError(e instanceof Error ? e.message : 'check the question')
  }
}

/** Correct a question; locked once anyone has started the exam. */
export async function updateExamQuestion(repo: TaskRepository, taskId: string, questionId: string, input: Parameters<typeof normalizeNewQuestion>[0]): Promise<void> {
  const task = examTask(await visibleTask(repo, taskId, true))
  await assertQuestionsUnlocked(repo, task.id)
  if (!(await repo.updateQuestion(task.id, questionId, cleanQuestion(input)))) throw new TaskNotFoundError('question')
}

export async function deleteExamQuestion(repo: TaskRepository, taskId: string, questionId: string): Promise<void> {
  const task = examTask(await visibleTask(repo, taskId, true))
  await assertQuestionsUnlocked(repo, task.id)
  if (!(await repo.deleteQuestion(task.id, questionId))) throw new TaskNotFoundError('question')
}

/** Most questions one weekly exam takes from uploaded papers. */
export const MAX_EXAM_QUESTIONS = 150

/** Where a weekly exam's uploaded question papers live in the bucket. */
export const examPaperFolder = (taskId: string) => `tasks/${taskId}/question-paper`

type ReadPaperQuestions = { text: string; options: string[]; correctIndex: number; explanation: string | null }[]
type PaperTarget = { label: string; existingTexts: string[]; existing: { text: string; options: string[] }[]; room: number }

/**
 * The director uploaded a question paper for the weekly exam: `read` turns it into MCQs (the AI, behind a
 * port). Nothing is saved: they are shown to be checked, and saveExamPaper puts them in.
 */
export async function readExamPaper(
  repo: TaskRepository,
  taskId: string,
  storageKey: string,
  read: (target: PaperTarget) => Promise<{ questions: ReadPaperQuestions; skipped: number; leftOut?: LeftOut[] }>,
  today: string,
): Promise<{ task: TaskWithWeek; questions: ReadPaperQuestions; skipped: number; leftOut: LeftOut[] }> {
  const task = examTask(await visibleTask(repo, taskId, true))
  if (!storageKey.startsWith(examPaperFolder(task.id) + '/')) throw new TaskValidationError('that upload does not belong to this exam')
  assertNotClosed(task, today)
  await assertQuestionsUnlocked(repo, task.id)
  const existing = await repo.listQuestions(task.id)
  const { questions, skipped, leftOut = [] } = await read({ label: task.title, existingTexts: existing.map((q) => q.text), existing: bothWordings(existing), room: MAX_EXAM_QUESTIONS - existing.length })
  return { task, questions, skipped, leftOut }
}

/**
 * Save on the questions read from a paper, as the director left them: they go in after the exam's existing
 * ones, under the paper. This opens the exam to students at once. Locked once anyone has started the exam.
 */
export async function saveExamPaper(repo: TaskRepository, taskId: string, paper: { storageKey: string; filename: string }, input: unknown, today: string): Promise<{ task: TaskWithWeek; added: number; leftOut: LeftOut[] }> {
  const { task, questions, leftOut } = await readExamPaper(repo, taskId, paper.storageKey, async ({ existing, room }) => checkedQuestions(input, { existingQuestions: existing, room }), today)
  await repo.addPaper({ taskId: task.id, storageKey: paper.storageKey, filename: paper.filename.trim().slice(0, 200) || 'Question paper', questions })
  return { task, added: questions.length, leftOut }
}

/** In place of a paper's id: the questions that belong to no listed paper. */
export const LOOSE_QUESTIONS = 'other'

/**
 * Deletes an uploaded paper with every question read from it, or (LOOSE_QUESTIONS) the questions that came
 * from no listed paper. Locked once anyone has started the exam. `storageKey` is the file to take out of the bucket.
 */
export async function deleteExamPaper(repo: TaskRepository, taskId: string, paperId: string): Promise<{ task: TaskWithWeek; name: string; deleted: number; storageKey: string | null }> {
  const task = examTask(await visibleTask(repo, taskId, true))
  await assertQuestionsUnlocked(repo, task.id)
  if (paperId === LOOSE_QUESTIONS) return { task, name: 'other questions', deleted: await repo.deleteLooseQuestions(task.id), storageKey: null }
  const paper = (await repo.listPapers(task.id)).find((p) => p.id === paperId)
  if (!paper) throw new TaskNotFoundError('paper')
  const deleted = (await repo.listQuestions(task.id)).filter((q) => q.paperId === paper.id).length
  await repo.deletePaper(paper.id)
  return { task, name: paper.filename, deleted, storageKey: paper.storageKey }
}
