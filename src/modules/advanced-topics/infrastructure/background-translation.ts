import 'server-only'
import { aiQuestionAi } from '@/modules/mentorship/infrastructure/ai-translator'
import { translateQuestions } from '../application/advanced-topics'
import { advancedTopicsRepository } from './prisma-advanced-topics-repository'

let running = false
let again = false

/**
 * Puts every question into both languages, after the response has gone: nobody presses a button or keeps a
 * page open. One run at a time in this server; anything added meanwhile is picked up by the same run.
 */
export async function translateInBackground(actorId: string | null): Promise<void> {
  if (running) {
    again = true
    return
  }
  running = true
  try {
    do {
      again = false
      for (;;) {
        const out = await translateQuestions(advancedTopicsRepository, aiQuestionAi, actorId)
        if (out.remaining === 0 || out.translated === 0) break
      }
    } while (again)
  } catch (e) {
    // AI not set up or unreachable: the English stays, and the next look tries again.
    console.error('Advanced Topics translation', e)
  } finally {
    running = false
  }
}
