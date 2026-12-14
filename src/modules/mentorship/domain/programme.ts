/**
 * SMART TOPICS programme domain — entity shapes and input validation, ZERO I/O.
 * The calendar rules (which exam opens when) live in ./schedule.
 */
import type { MlFields, MlText } from './bilingual'

import { PROGRAMME_DAYS, isDateString } from './schedule'

export interface ProgrammeEntity {
  id: string
  title: string
  targetExam: string | null
  description: string | null
  published: boolean
  createdAt: Date
}

export interface DayFileEntity {
  id: string
  dayId: string
  /** null = the teacher's file; otherwise the student who uploaded it. */
  appUserId: string | null
  filename: string
  contentType: string
  bytes: number
  pageCount: number
  /** How many of those pages are notes, before the practice questions (see domain/notes-cut). Null = not looked yet. */
  notesEnd?: number | null
  /** When the practice questions in this file were collected into the question bank; null = not yet. */
  questionsBankedAt?: Date | null
  /** 'en' | 'ml' (see domain/note-language). */
  language: string
  createdAt: Date
}

export interface DayEntity {
  id: string
  programmeId: string
  dayNumber: number
  title: string
  titleMl: string | null
  notes: string | null
  keyFacts: string[]
  aiGeneratedAt: Date | null
  /** When staff last checked and saved the day; null while an AI draft waits to be checked. */
  savedAt?: Date | null
}

/**
 * Students see a day (its notes, key facts and quick check) only once a super admin or staff member has saved
 * it. Until then it is a draft only staff see: an AI read nobody has checked, or notes still being put up.
 */
export function isDayOpenToStudents(day: { savedAt?: Date | null } | null | undefined): boolean {
  return Boolean(day?.savedAt)
}

export interface DayQuestionRow extends MlFields {
  id: string
  dayId: string
  position: number
  text: string
  /** Empty for a fill-in-the-blank question; the choices of an older multiple-choice one. */
  options: string[]
  correctIndex: number
  /** What fills the blank (null for an older multiple-choice question). */
  answer: string | null
  acceptedAnswers: string[]
  explanation: string | null
}

export interface DayCheckRow {
  enrolmentId: string
  dayNumber: number
  score: number
  total: number
  attempts: number
  passed: boolean
  /** IST date of the first pass. */
  passedOn: string | null
  /** Seconds from opening the day to the first pass (null if never timed). */
  studySeconds: number | null
  missedQuestionIds: string[]
  /** What the student answered in the attempt that saved the day (null before it is saved). */
  savedAnswers?: SavedAnswer[] | null
  updatedAt: Date
}

/**
 * One question as the student met it in the attempt that saved a day, with their answer: a copy, so it still
 * shows the same after staff edit the day's questions.
 */
export interface SavedAnswer {
  kind: 'blank' | 'choice'
  text: string
  given: string | number | null
  right: boolean
  answer: string
  options: string[]
  correctIndex: number
  explanation: string | null
  /** The approved Malayalam as the student met it. */
  ml?: MlText
}

function readMl(json: unknown): { ml?: MlText } {
  const m = (json ?? {}) as Record<string, unknown>
  if (typeof m.text !== 'string' || !Array.isArray(m.options) || !m.options.every((o) => typeof o === 'string')) return {}
  return { ml: { text: m.text, options: m.options as string[], explanation: typeof m.explanation === 'string' ? m.explanation : null } }
}

/** The stored JSON → saved answers; anything unreadable is dropped (never throws). */
export function readSavedAnswers(json: unknown): SavedAnswer[] | null {
  if (!Array.isArray(json)) return null
  const out: SavedAnswer[] = []
  for (const x of json as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object' || typeof x.text !== 'string' || typeof x.answer !== 'string') continue
    out.push({
      kind: x.kind === 'choice' ? 'choice' : 'blank',
      text: x.text,
      given: typeof x.given === 'string' || typeof x.given === 'number' ? x.given : null,
      right: x.right === true,
      answer: x.answer,
      options: Array.isArray(x.options) ? x.options.filter((o): o is string => typeof o === 'string') : [],
      correctIndex: typeof x.correctIndex === 'number' ? x.correctIndex : 0,
      explanation: typeof x.explanation === 'string' ? x.explanation : null,
      ...readMl(x.ml),
    })
  }
  return out
}

export interface ExamEntity {
  id: string
  programmeId: string
  dayNumber: number
}

export interface QuestionRow extends MlFields {
  id: string
  examId: string
  position: number
  text: string
  options: string[]
  correctIndex: number
  explanation: string | null
}

export interface EnrolmentEntity {
  id: string
  programmeId: string
  appUserId: string
  /** 'YYYY-MM-DD' (IST): the date of Day 1. */
  startsOn: string
  status: string
}

export interface AttemptRow {
  id: string
  examId: string
  enrolmentId: string
  score: number
  total: number
  correct: number
  wrong: number
  answers: (number | null)[]
  createdAt: Date
}

export class MentorshipValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MentorshipValidationError'
  }
}

export class MentorshipNotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`)
    this.name = 'MentorshipNotFoundError'
  }
}

export class MentorshipConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MentorshipConflictError'
  }
}

function clean(raw: string | null | undefined, max: number, field: string, required = false): string | null {
  const text = (raw ?? '').trim().replace(/[ \t]+/g, ' ')
  if (!text) {
    if (required) throw new MentorshipValidationError(`${field} is required`)
    return null
  }
  if (text.length > max) throw new MentorshipValidationError(`${field} must be ${max} characters or fewer`)
  return text
}

export function normalizeNewProgramme(input: { title?: string | null; targetExam?: string | null; description?: string | null }) {
  return {
    title: clean(input.title, 120, 'name', true)!,
    targetExam: clean(input.targetExam, 120, 'target exam'),
    description: clean(input.description, 1000, 'description'),
  }
}

export function normalizeDay(input: { dayNumber?: number | null; title?: string | null; titleMl?: string | null; notes?: string | null; keyFacts?: string | string[] | null }) {
  const n = input.dayNumber
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > PROGRAMME_DAYS) {
    throw new MentorshipValidationError(`day must be a number from 1 to ${PROGRAMME_DAYS}`)
  }
  const notes = (input.notes ?? '').trim()
  if (notes.length > 50_000) throw new MentorshipValidationError('notes are too long')
  const rawFacts = Array.isArray(input.keyFacts) ? input.keyFacts : (input.keyFacts ?? '').split(/\r?\n/)
  const keyFacts = rawFacts.map((f) => f.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean).slice(0, 12)
  if (keyFacts.some((f) => f.length > 200)) throw new MentorshipValidationError('each key fact must be 200 characters or fewer')
  return {
    dayNumber: n,
    keyFacts,
    title: clean(input.title, 160, 'topic', true)!,
    titleMl: clean(input.titleMl, 160, 'Malayalam topic'),
    notes: notes || null,
  }
}

export function normalizeEnrolment(input: { email?: string | null; joinedOn?: string | null }, today: string) {
  const email = (input.email ?? '').trim().toLowerCase()
  if (!email || !email.includes('@')) throw new MentorshipValidationError('enter the student’s email')
  const joinedOn = (input.joinedOn ?? '').trim() || today
  if (!isDateString(joinedOn)) throw new MentorshipValidationError('joining date must look like 2026-11-23')
  return { email, joinedOn }
}

const FILENAME_MAX = 150
export function normalizeFileMeta(input: { filename?: string | null; contentType?: string | null; bytes?: number | null }) {
  const filename = (input.filename ?? '').trim().slice(0, FILENAME_MAX)
  if (!filename) throw new MentorshipValidationError('file name is required')
  const contentType = (input.contentType ?? '').trim()
  const bytes = input.bytes
  if (!contentType) throw new MentorshipValidationError('file type is required')
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) throw new MentorshipValidationError('the file is empty')
  return { filename, contentType, bytes: Math.round(bytes) }
}

/** A student's answers for one exam, trimmed to what the key accepts. */
export function normalizeAnswers(answers: unknown, count: number): (number | null)[] {
  if (!Array.isArray(answers)) throw new MentorshipValidationError('answers are required')
  return Array.from({ length: count }, (_, i) => (typeof answers[i] === 'number' && Number.isInteger(answers[i]) ? (answers[i] as number) : null))
}
