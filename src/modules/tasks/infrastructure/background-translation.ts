import 'server-only'
import { aiQuestionAi } from '@/modules/mentorship/infrastructure/ai-translator'
import { translateExamQuestions } from '../application/translate-questions'
import { dateInIst } from '../domain/task'
import { examTranslationRepository } from './prisma-exam-translation-repository'

let running = false
let again = false

/**
 * Puts the weekly and current affairs questions into both languages after the response has gone, as Advanced
 * Topics does. One run at a time in this server; questions added meanwhile are picked up by the same run.
 */
export async function translateExamsInBackground(actorId: string | null): Promise<void> {
  if (running) {
    again = true
    return
  }
  running = true
  try {
    do {
      again = false
      for (;;) {
        const out = await translateExamQuestions(examTranslationRepository, aiQuestionAi, actorId, dateInIst(new Date()))
        if (out.remaining === 0 || out.translated === 0) break
      }
    } while (again)
  } catch (e) {
    // AI not set up or unreachable: the questions stay as they are, and staff opening the exam tries again.
    console.error('Exam translation', e)
  } finally {
    running = false
  }
}
