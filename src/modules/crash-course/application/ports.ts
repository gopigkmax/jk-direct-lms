import type { Translated } from '@/modules/mentorship/domain/translation'
import type { CrashSettings, ResultRow } from '../domain/crash-course'
import type { Repeat } from '../domain/repeats'

export interface CrashCourseRow extends CrashSettings {
  clearedAt: Date | null
}

export interface CrashTopicRow {
  id: string
  title: string
  durationMinutes: number
  /** How many questions the exam asks; null = all. */
  questionLimit: number | null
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
  sourceFile: string | null
  checkAnswer: boolean
  textMl: string | null
  optionsMl: string[]
  explanationMl: string | null
  mlNote: string | null
}

/** Both languages of a question; `text` is the English. */
export type CrashTranslation = Pick<CrashQuestionRow, 'text' | 'options' | 'explanation' | 'textMl' | 'optionsMl' | 'explanationMl' | 'mlNote'>

export interface CrashTranslator {
  translate(questions: { text: string; options: string[]; explanation: string | null }[], actorId: string | null): Promise<Translated[]>
}

/** Says which questions of a topic repeat an earlier one. */
export interface CrashRepeatFinder {
  find(questions: { text: string; options: string[] }[], actorId: string | null): Promise<Repeat[]>
}

export interface CrashStartRow {
  /** Seconds the exam screen has been open. */
  activeSeconds: number
  lastTickAt: Date | null
}

export interface CrashAttemptRow {
  topicId: string
  score: number
  total: number
  correct: number
  wrong: number
  answers: (number | null)[]
  secondsTaken: number | null
}

export interface CrashCourseRepository {
  /** The one settings row (made if it is missing). */
  getCourse(): Promise<CrashCourseRow>
  saveSettings(data: CrashSettings): Promise<void>

  listTopics(): Promise<CrashTopicRow[]>
  findTopic(id: string): Promise<CrashTopicRow | null>
  createTopic(data: { title: string; durationMinutes: number; questionLimit?: number | null }): Promise<CrashTopicRow>
  updateTopic(id: string, data: { title: string; durationMinutes: number; questionLimit?: number | null }): Promise<void>
  deleteTopic(id: string): Promise<void>

  listQuestions(topicId: string): Promise<CrashQuestionRow[]>
  /** Topics / a topic's questions take the positions of these ids, first to last. */
  reorderTopics(ids: string[]): Promise<void>
  reorderQuestions(topicId: string, ids: string[]): Promise<void>
  addQuestion(topicId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null; sourceFile?: string; checkAnswer?: boolean }): Promise<CrashQuestionRow>
  /** False when the question is not in this topic. */
  updateQuestion(topicId: string, questionId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null; checkAnswer: boolean; textMl: null; optionsMl: string[]; explanationMl: null; mlNote: null }): Promise<boolean>
  /** Saves only while the question still reads as it did when it was sent: an edit made meanwhile wins. */
  saveTranslation(sent: Pick<CrashQuestionRow, 'id' | 'text' | 'options'>, data: Partial<CrashTranslation>): Promise<void>
  /** False when the question is not in this topic. */
  deleteQuestion(topicId: string, questionId: string): Promise<boolean>
  /** After the exam: removes every question and notes when. Scores stay. */
  clearQuestions(): Promise<void>

  /** Records the first start only; returns when it started. */
  startTopic(topicId: string, appUserId: string): Promise<Date>
  findStart(topicId: string, appUserId: string): Promise<CrashStartRow | null>
  /** Adds time spent on the exam screen (the heartbeat rule caps it); returns the total so far. */
  addActiveSeconds(topicId: string, appUserId: string, seconds: number, now: Date): Promise<number>
  findAttempt(topicId: string, appUserId: string): Promise<CrashAttemptRow | null>
  /** This person's hand-ins, for the topic list. */
  listAttempts(appUserId: string): Promise<CrashAttemptRow[]>
  /** Throws CrashCourseConflictError if this person already handed this topic in. */
  saveAttempt(data: { topicId: string; appUserId: string; score: number; total: number; correct: number; wrong: number; answers: (number | null)[]; secondsTaken: number }): Promise<void>
  /** Forgets this person's start and hand-in on a topic; false when there was neither. */
  resetAttempt(topicId: string, appUserId: string): Promise<boolean>
  /** Every hand-in with the student's name, for the staff. */
  listResults(): Promise<ResultRow[]>
}
