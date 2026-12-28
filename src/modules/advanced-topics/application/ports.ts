import type { Translated } from '@/modules/mentorship/domain/translation'
import type { AdvancedSettings, ResultRow } from '../domain/advanced-topics'
import type { Repeat } from '../domain/repeats'

export interface AdvancedTopicRow {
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

export interface AdvancedQuestionRow {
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
export type AdvancedTranslation = Pick<AdvancedQuestionRow, 'text' | 'options' | 'explanation' | 'textMl' | 'optionsMl' | 'explanationMl' | 'mlNote'>

export interface AdvancedTranslator {
  translate(questions: { text: string; options: string[]; explanation: string | null }[], actorId: string | null): Promise<Translated[]>
}

/** Says which questions of a topic repeat an earlier one. */
export interface AdvancedRepeatFinder {
  find(questions: { text: string; options: string[] }[], actorId: string | null): Promise<Repeat[]>
}

export interface AdvancedStartRow {
  /** Seconds the exam screen has been open. */
  activeSeconds: number
  lastTickAt: Date | null
}

export interface AdvancedAttemptRow {
  topicId: string
  score: number
  total: number
  correct: number
  wrong: number
  answers: (number | null)[]
  secondsTaken: number | null
}

export interface AdvancedTopicsRepository {
  /** The one settings row (made if it is missing). */
  getCourse(): Promise<AdvancedSettings>
  saveSettings(data: AdvancedSettings): Promise<void>

  listTopics(): Promise<AdvancedTopicRow[]>
  findTopic(id: string): Promise<AdvancedTopicRow | null>
  createTopic(data: { title: string; durationMinutes: number; questionLimit?: number | null }): Promise<AdvancedTopicRow>
  updateTopic(id: string, data: { title: string; durationMinutes: number; questionLimit?: number | null }): Promise<void>
  deleteTopic(id: string): Promise<void>

  listQuestions(topicId: string): Promise<AdvancedQuestionRow[]>
  /** Topics / a topic's questions take the positions of these ids, first to last. */
  reorderTopics(ids: string[]): Promise<void>
  reorderQuestions(topicId: string, ids: string[]): Promise<void>
  addQuestion(topicId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null; sourceFile?: string; checkAnswer?: boolean }): Promise<AdvancedQuestionRow>
  /** False when the question is not in this topic. */
  updateQuestion(topicId: string, questionId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null; checkAnswer: boolean; textMl: null; optionsMl: string[]; explanationMl: null; mlNote: null }): Promise<boolean>
  /** Saves only while the question still reads as it did when it was sent: an edit made meanwhile wins. */
  saveTranslation(sent: Pick<AdvancedQuestionRow, 'id' | 'text' | 'options'>, data: Partial<AdvancedTranslation>): Promise<void>
  /** False when the question is not in this topic. */
  deleteQuestion(topicId: string, questionId: string): Promise<boolean>

  /** Records the first start only; returns when it started. */
  startTopic(topicId: string, appUserId: string): Promise<Date>
  findStart(topicId: string, appUserId: string): Promise<AdvancedStartRow | null>
  /** Adds time spent on the exam screen (the heartbeat rule caps it); returns the total so far. */
  addActiveSeconds(topicId: string, appUserId: string, seconds: number, now: Date): Promise<number>
  findAttempt(topicId: string, appUserId: string): Promise<AdvancedAttemptRow | null>
  /** This person's hand-ins, for the topic list. */
  listAttempts(appUserId: string): Promise<AdvancedAttemptRow[]>
  /** Throws AdvancedTopicsConflictError if this person already handed this topic in. */
  saveAttempt(data: { topicId: string; appUserId: string; score: number; total: number; correct: number; wrong: number; answers: (number | null)[]; secondsTaken: number }): Promise<void>
  /** Forgets this person's start and hand-in on a topic; false when there was neither. */
  resetAttempt(topicId: string, appUserId: string): Promise<boolean>
  /** Every hand-in with the student's name, for the staff. */
  listResults(): Promise<ResultRow[]>
}
