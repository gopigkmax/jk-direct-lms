import type {
  TaskAttemptEntity,
  TaskFileEntity,
  TaskReviewEntity,
  TaskWeekEntity,
  WeeklyTaskEntity,
} from '../domain/task'
import type { MonthlyExamEntity } from '../domain/monthly-exam'

export interface PersonRef {
  id: string
  email: string
  name: string | null
}

/** A question paper uploaded to a weekly exam. */
export interface TaskPaperRow {
  id: string
  taskId: string
  storageKey: string
  filename: string
  createdAt: Date
}

/** A question's Malayalam, beside its English. */
export interface SecondLanguage {
  textMl: string | null
  optionsMl: string[]
  explanationMl: string | null
  /** What the translation check wants a person to look at. */
  mlNote: string | null
}

export interface TaskQuestionRow extends Partial<SecondLanguage> {
  id: string
  taskId: string
  /** The uploaded paper it was read from; null when it was added by hand. */
  paperId: string | null
  position: number
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

export type WeekWithTasks = TaskWeekEntity & { tasks: WeeklyTaskEntity[] }
export type TaskWithWeek = WeeklyTaskEntity & { week: TaskWeekEntity }
export type StoredTaskFile = TaskFileEntity & { storageKey: string }

/** Tasks come back with an exam's `opensOn` already moved to the day its paper was uploaded (examOpensOn). */
export interface TaskRepository {
  listWeeks(opts: { includeDrafts: boolean }): Promise<WeekWithTasks[]>
  /** Creates a live week with these tasks. Throws TaskConflictError if the week already exists. */
  createWeek(startsOn: string, tasks: Omit<WeeklyTaskEntity, 'id' | 'weekId'>[]): Promise<WeekWithTasks>

  findTask(id: string): Promise<TaskWithWeek | null>
  updateTask(id: string, data: Pick<WeeklyTaskEntity, 'note' | 'opensOn' | 'dueOn' | 'target' | 'durationMinutes'>): Promise<void>

  /** Active people who do the tasks: their role can see tasks but not manage them. */
  listStudents(): Promise<PersonRef[]>
  findPerson(id: string): Promise<PersonRef | null>
  /** When the person was added to the app (null if unknown). */
  personSince(id: string): Promise<Date | null>

  /** Files for these tasks, optionally for one student only, oldest first. */
  listFiles(taskIds: string[], appUserId?: string): Promise<TaskFileEntity[]>
  findFile(id: string): Promise<StoredTaskFile | null>
  addFile(data: Omit<StoredTaskFile, 'id' | 'createdAt'>): Promise<TaskFileEntity>
  deleteFile(id: string): Promise<void>

  listReviews(taskIds: string[], appUserId?: string): Promise<TaskReviewEntity[]>
  saveReview(data: { taskId: string; appUserId: string; status: 'checked' | 'redo'; remark: string | null; reviewedById: string | null }): Promise<void>

  listQuestions(taskId: string): Promise<TaskQuestionRow[]>
  countQuestions(taskIds: string[]): Promise<Map<string, number>>
  addQuestion(taskId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }): Promise<TaskQuestionRow>
  /** False when the question is not in this task. */
  deleteQuestion(taskId: string, questionId: string): Promise<boolean>
  /** False when the question is not there. */
  updateQuestion(taskId: string, questionId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }): Promise<boolean>

  listPapers(taskId: string): Promise<TaskPaperRow[]>
  /** Saves the paper and its questions (after the exam's existing ones) in one go: it opens the exam, so students must never see half of it. */
  addPaper(data: { taskId: string; storageKey: string; filename: string; questions: { text: string; options: string[]; correctIndex: number; explanation: string | null }[] }): Promise<TaskPaperRow>
  /** Deletes the paper and every question read from it. */
  deletePaper(paperId: string): Promise<void>
  /** Deletes the questions that belong to no paper; returns how many. */
  deleteLooseQuestions(taskId: string): Promise<number>

  /** Records the first start only; returns when it started. */
  startExam(taskId: string, appUserId: string): Promise<Date>
  listStarts(taskIds: string[], appUserId?: string): Promise<{ taskId: string; appUserId: string; startedAt: Date }[]>
  listAttempts(taskIds: string[], appUserId?: string): Promise<TaskAttemptEntity[]>
  /** Throws TaskConflictError if this student already has an attempt. */
  saveAttempt(data: Omit<TaskAttemptEntity, 'id' | 'createdAt'>): Promise<TaskAttemptEntity>
}

// ── the monthly exams ────────────────────────────────────────────────────────

export type MonthlyExamSummary = MonthlyExamEntity & { materials: number; questions: number; starts: number; attempts: number }

export interface MonthlyMaterialRow {
  id: string
  examId: string
  title: string
  storageKey: string
  filename: string
  contentType: string
  bytes: number
  createdAt: Date
}

export type MonthlyQuestionRow = Omit<TaskQuestionRow, 'taskId' | 'paperId'> & { examId: string }

export interface MonthlyResultRow {
  appUserId: string
  name: string
  score: number
  total: number
}

export type NewMonthlyQuestion = Pick<MonthlyQuestionRow, 'text' | 'options' | 'correctIndex' | 'explanation'>

export interface MonthlyExamRepository {
  /** Newest month first. */
  list(): Promise<MonthlyExamSummary[]>
  find(id: string): Promise<MonthlyExamSummary | null>
  /** The subject's exam for the month, made from `data` when there is none yet. */
  ensure(data: Omit<MonthlyExamEntity, 'id'>): Promise<MonthlyExamSummary>
  update(id: string, data: Partial<Pick<MonthlyExamEntity, 'opensOn' | 'closesOn' | 'durationMinutes' | 'published'>>): Promise<void>

  listMaterials(examId: string): Promise<MonthlyMaterialRow[]>
  findMaterial(id: string): Promise<MonthlyMaterialRow | null>
  addMaterial(data: Omit<MonthlyMaterialRow, 'id' | 'createdAt'>): Promise<MonthlyMaterialRow>
  deleteMaterial(id: string): Promise<void>

  listQuestions(examId: string): Promise<MonthlyQuestionRow[]>
  /** Adds them after the existing ones, all or none. */
  addQuestions(examId: string, data: NewMonthlyQuestion[]): Promise<void>
  /** False when the question is not in this exam. */
  updateQuestion(examId: string, questionId: string, data: NewMonthlyQuestion): Promise<boolean>
  /** False when the question is not in this exam. */
  deleteQuestion(examId: string, questionId: string): Promise<boolean>
  /** Deletes every question; returns how many. */
  clearQuestions(examId: string): Promise<number>

  /** Records the first start only; returns when it started. */
  startExam(examId: string, appUserId: string): Promise<Date>
  findStart(examId: string, appUserId: string): Promise<Date | null>
  findAttempt(examId: string, appUserId: string): Promise<{ answers: (number | null)[]; score: number; total: number } | null>
  /** Throws TaskConflictError if this student already has an attempt. */
  saveAttempt(data: { examId: string; appUserId: string; score: number; total: number; correct: number; wrong: number; answers: (number | null)[] }): Promise<void>
  /** The exams this person started, with their marks once handed in. */
  listMine(appUserId: string): Promise<{ examId: string; score: number | null; total: number | null }[]>
  /** Who has sat it, best first. */
  listResults(examId: string): Promise<MonthlyResultRow[]>
}
