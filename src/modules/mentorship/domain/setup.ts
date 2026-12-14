/**
 * SMART TOPICS set-up — pure logic, ZERO I/O: what staff should fill in next.
 */

import { PROGRAMME_DAYS, examSlots } from './schedule'

export type SetupTask = { kind: 'topic'; dayNumber: number } | { kind: 'exam'; dayNumber: number } | { kind: 'review' }

/**
 * The first gap in the programme: a topic staff have not saved, or an exam with no questions, whichever
 * comes first (a day's topic before the exam that follows it). With nothing missing, it is time to review.
 */
export function nextSetupTask(days: { dayNumber: number; savedAt?: Date | null }[], exams: { dayNumber: number; questionCount: number }[]): SetupTask {
  const saved = new Set(days.filter((d) => d.savedAt).map((d) => d.dayNumber))
  const asked = new Set(exams.filter((e) => e.questionCount > 0).map((e) => e.dayNumber))
  const topic = Array.from({ length: PROGRAMME_DAYS }, (_, i) => i + 1).find((n) => !saved.has(n))
  const exam = examSlots().find((s) => !asked.has(s.dayNumber))?.dayNumber
  if (topic !== undefined && (exam === undefined || topic <= exam)) return { kind: 'topic', dayNumber: topic }
  if (exam !== undefined) return { kind: 'exam', dayNumber: exam }
  return { kind: 'review' }
}
