import type { LlmFile } from '@/modules/ai/domain/files'
import type {
  AssistantContext,
  BehindCard,
  ClassBriefing,
  CoachContext,
  CompanionAuthor,
  CompanionKind,
  CompanionMessageEntity,
  PoolQuestion,
  StudentVibe,
  TopCard,
  WeakAreas,
} from '../domain/companion'

export interface NewCompanionMessage {
  appUserId: string
  author: CompanionAuthor
  kind: CompanionKind
  body: string
  data?: unknown
  usedAi?: boolean
}

export interface CompanionRepository {
  /** The latest `limit` messages, oldest first. */
  listRecent(appUserId: string, limit: number): Promise<CompanionMessageEntity[]>
  add(message: NewCompanionMessage): Promise<CompanionMessageEntity>
  /** AI-written replies since `since`. */
  countAiSince(appUserId: string, since: Date): Promise<number>
  /** When the latest message of this kind was written, or null. */
  lastOfKind(appUserId: string, kind: CompanionKind): Promise<Date | null>
}

export interface TodayTopic {
  dayNumber: number
  title: string
  href: string
  done: boolean
}

/** What the companion reads from the rest of the app (Smart Topics, subjects, the class). */
export interface StudyFacts {
  /** The student's brief for the AI. */
  coachContext(appUserId: string, name: string, today: string): Promise<CoachContext>
  assistantContext(name: string, today: string): Promise<AssistantContext>
  /** How the student is doing, for the tone of their hello. */
  vibe(appUserId: string, today: string): Promise<StudentVibe>
  weakAreas(appUserId: string, today: string): Promise<WeakAreas>
  todayTopic(appUserId: string, today: string): Promise<TodayTopic | null>
  /** Question-bank questions from the days the student has reached, plus their weak days. */
  quizPool(appUserId: string, today: string): Promise<{ pool: PoolQuestion[]; weakDays: number[] }>
  behind(today: string): Promise<BehindCard | null>
  /** Staff's class at a glance (the daily briefing). */
  briefing(today: string): Promise<ClassBriefing | null>
  /** The best students by overall score. */
  top(today: string): Promise<TopCard | null>
  /** The student's last study (opening, reading or checking a day), or null if never. */
  lastStudyAt(appUserId: string): Promise<Date | null>
}

export interface CompanionResponder {
  reply(input: { system: string; user: string; files?: LlmFile[] }, actorId: string | null): Promise<string>
}
