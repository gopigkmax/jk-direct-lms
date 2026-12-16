import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import type { CrashRepeatFinder } from '../application/ports'
import { REPEATS_PROMPT, RepeatsSchema, repeatsRequest } from '../domain/repeats'

export const aiRepeatFinder: CrashRepeatFinder = {
  async find(questions, actorId) {
    const { data } = await askForObject({ llm, usage: aiUsageWriter }, { feature: 'question_paper_read', actorId }, { schema: RepeatsSchema, name: 'repeats', system: REPEATS_PROMPT, user: repeatsRequest(questions), reasoningEffort: 'medium', timeoutMs: 300_000 })
    return data.repeats
  },
}
