import type { CrashSettings } from '../domain/crash-course'

export interface CrashCourseRow extends CrashSettings {
  clearedAt: Date | null
}

export interface CrashTopicRow {
  id: string
  title: string
  durationMinutes: number
  position: number
  questions: number
  /** How many people have started / handed in. */
  starts: number
  attempts: number
}

export interface CrashQuestionRow {
  id: string
  topicId: string
  position: number
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

export interface CrashAttemptRow {
  topicId: string
  score: number
  total: number
  correct: number
  wrong: number
  answers: (number | null)[]
}

export interface CrashCourseRepository {
  /** The one settings row (made if it is missing). */
  getCourse(): Promise<CrashCourseRow>
  saveSettings(data: CrashSettings): Promise<void>

  listTopics(): Promise<CrashTopicRow[]>
  findTopic(id: string): Promise<CrashTopicRow | null>
  createTopic(data: { title: string; durationMinutes: number }): Promise<CrashTopicRow>
  updateTopic(id: string, data: { title: string; durationMinutes: number }): Promise<void>
  deleteTopic(id: string): Promise<void>

  listQuestions(topicId: string): Promise<CrashQuestionRow[]>
  addQuestion(topicId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }): Promise<CrashQuestionRow>
  /** False when the question is not in this topic. */
  deleteQuestion(topicId: string, questionId: string): Promise<boolean>
  /** After the exam: removes every question and notes when. Scores stay. */
  clearQuestions(): Promise<void>

  /** Records the first start only; returns when it started. */
  startTopic(topicId: string, appUserId: string): Promise<Date>
  findStart(topicId: string, appUserId: string): Promise<Date | null>
  findAttempt(topicId: string, appUserId: string): Promise<CrashAttemptRow | null>
  /** This person's hand-ins, for the topic list. */
  listAttempts(appUserId: string): Promise<CrashAttemptRow[]>
  /** Throws CrashCourseConflictError if this person already handed this topic in. */
  saveAttempt(data: { topicId: string; appUserId: string; score: number; total: number; correct: number; wrong: number; answers: (number | null)[] }): Promise<void>
}
