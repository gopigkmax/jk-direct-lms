/**
 * SUBJECTS domain — pure logic, ZERO I/O.
 *
 * The Kerala PSC syllabus as subjects, grouped the way students think about it. The list lives in
 * code (a subject is referred to by its `key` everywhere); notes and quizzes are rows that point at it.
 * A new subject is one line here — keys are stable and never renamed.
 */

export const SUBJECT_GROUPS = ['Kerala', 'India', 'World', 'Science', 'Aptitude', 'Languages', 'Special topics', 'General'] as const
export type SubjectGroup = (typeof SUBJECT_GROUPS)[number]

export interface SubjectDef {
  key: string
  name: string
  group: SubjectGroup
  /** A lucide icon name, picked by the UI (src/components/subjects). */
  icon: string
}

// From the Kerala PSC syllabi (10th, 12th and degree-level preliminaries, LDC, LGS and post-specific
// papers). "Special topics" are the sections a post's paper adds on top of the common ones.
export const SUBJECTS: readonly SubjectDef[] = [
  { key: 'kerala-history', name: 'Kerala History', group: 'Kerala', icon: 'scroll' },
  { key: 'kerala-geography', name: 'Kerala Geography', group: 'Kerala', icon: 'map' },
  { key: 'kerala-renaissance', name: 'Kerala Renaissance', group: 'Kerala', icon: 'sunrise' },
  { key: 'kerala-governance', name: 'Kerala Governance', group: 'Kerala', icon: 'building' },
  { key: 'kerala-culture', name: 'Arts, Culture & Literature', group: 'Kerala', icon: 'palette' },
  { key: 'kerala-facts', name: 'Facts about Kerala', group: 'Kerala', icon: 'pin' },
  { key: 'indian-history', name: 'Indian History', group: 'India', icon: 'landmark' },
  { key: 'national-movement', name: 'National Movement', group: 'India', icon: 'flag' },
  { key: 'indian-geography', name: 'Indian Geography', group: 'India', icon: 'mountain' },
  { key: 'constitution', name: 'Indian Constitution', group: 'India', icon: 'book' },
  { key: 'civics', name: 'Civics', group: 'India', icon: 'scale' },
  { key: 'economy', name: 'Indian Economy', group: 'India', icon: 'rupee' },
  { key: 'world-history', name: 'World History', group: 'World', icon: 'hourglass' },
  { key: 'world-geography', name: 'World Geography', group: 'World', icon: 'globe' },
  { key: 'international', name: 'International Bodies', group: 'World', icon: 'network' },
  { key: 'physics', name: 'Physics', group: 'Science', icon: 'atom' },
  { key: 'chemistry', name: 'Chemistry', group: 'Science', icon: 'flask' },
  { key: 'biology', name: 'Biology', group: 'Science', icon: 'leaf' },
  { key: 'public-health', name: 'Public Health', group: 'Science', icon: 'heart' },
  { key: 'science-tech', name: 'Science & Technology', group: 'Science', icon: 'rocket' },
  { key: 'maths', name: 'Simple Arithmetic', group: 'Aptitude', icon: 'calculator' },
  { key: 'mental-ability', name: 'Mental Ability & Reasoning', group: 'Aptitude', icon: 'brain' },
  { key: 'english', name: 'English', group: 'Languages', icon: 'letters' },
  { key: 'malayalam', name: 'മലയാളം', group: 'Languages', icon: 'languages' },
  { key: 'important-acts', name: 'Important Acts & Rights', group: 'Special topics', icon: 'gavel' },
  { key: 'welfare-schemes', name: 'Social Welfare Schemes', group: 'Special topics', icon: 'hand-heart' },
  { key: 'environment', name: 'Environment & Ecology', group: 'Special topics', icon: 'trees' },
  { key: 'disaster-management', name: 'Disaster Management', group: 'Special topics', icon: 'siren' },
  { key: 'cyber', name: 'Cyber Laws & Awareness', group: 'Special topics', icon: 'shield' },
  { key: 'human-rights', name: 'Human Rights & Gender', group: 'Special topics', icon: 'users' },
  { key: 'computer', name: 'Computer & IT', group: 'General', icon: 'monitor' },
  { key: 'current-affairs', name: 'Current Affairs', group: 'General', icon: 'news' },
  { key: 'sports', name: 'Sports', group: 'General', icon: 'trophy' },
  { key: 'general-knowledge', name: 'General Knowledge', group: 'General', icon: 'lightbulb' },
]

export function findSubject(key: string): SubjectDef | null {
  return SUBJECTS.find((s) => s.key === key) ?? null
}

export interface SubjectNoteEntity {
  id: string
  subjectKey: string
  title: string
  body: string | null
  filename: string | null
  contentType: string | null
  pageCount: number
  createdAt: Date
}

export interface SubjectQuizEntity {
  id: string
  subjectKey: string
  title: string
  published: boolean
  /** 'staff': the subject's quizzes. 'practice': an AI quiz one student made, seen only by its owner. */
  kind: 'staff' | 'practice'
  ownerId: string | null
  /** Drafted by AI from a note (staff still check it before publishing). */
  generated: boolean
  sourceNoteId: string | null
}

export class SubjectValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SubjectValidationError'
  }
}

export class SubjectNotFoundError extends Error {
  constructor(what: string) {
    super(`${what} not found`)
    this.name = 'SubjectNotFoundError'
  }
}

export class SubjectConflictError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SubjectConflictError'
  }
}

export function normalizeTitle(v: unknown, what = 'title'): string {
  const t = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''
  if (!t) throw new SubjectValidationError(`write the ${what}`)
  if (t.length > 160) throw new SubjectValidationError(`keep the ${what} under 160 characters`)
  return t
}

export function normalizeBody(v: unknown): string {
  const t = typeof v === 'string' ? v.trim() : ''
  if (!t) throw new SubjectValidationError('write the notes')
  if (t.length > 50_000) throw new SubjectValidationError('the notes are too long')
  return t
}

/** A best score as a whole percentage (0 when the paper had no questions). */
export function pct(score: number, total: number): number {
  return total > 0 ? Math.max(0, Math.round((score / total) * 100)) : 0
}
