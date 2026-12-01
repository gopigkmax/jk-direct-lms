import type {
  TaskAttemptEntity,
  TaskFileEntity,
  TaskReviewEntity,
  TaskWeekEntity,
  WeeklyTaskEntity,
} from '../domain/task'

export interface PersonRef {
  id: string
  email: string
  name: string | null
}

export interface TaskQuestionRow {
  id: string
  taskId: string
  position: number
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

export type WeekWithTasks = TaskWeekEntity & { tasks: WeeklyTaskEntity[] }
export type TaskWithWeek = WeeklyTaskEntity & { week: TaskWeekEntity }
export type StoredTaskFile = TaskFileEntity & { storageKey: string }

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

  /** Records the first start only; returns when it started. */
  startExam(taskId: string, appUserId: string): Promise<Date>
  listStarts(taskIds: string[], appUserId?: string): Promise<{ taskId: string; appUserId: string; startedAt: Date }[]>
  listAttempts(taskIds: string[], appUserId?: string): Promise<TaskAttemptEntity[]>
  /** Throws TaskConflictError if this student already has an attempt. */
  saveAttempt(data: Omit<TaskAttemptEntity, 'id' | 'createdAt'>): Promise<TaskAttemptEntity>
}
