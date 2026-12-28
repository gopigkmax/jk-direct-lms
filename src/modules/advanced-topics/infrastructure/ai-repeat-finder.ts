import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import { LlmContentFilterError } from '@/modules/ai/application/ports'
import type { AdvancedRepeatFinder } from '../application/ports'
import { REPEATS_PROMPT, RepeatsSchema, repeatsRequest } from '../domain/repeats'

const PIECE = 10

export const aiRepeatFinder: AdvancedRepeatFinder = {
  async find(questions, actorId) {
    const ask = async (some: typeof questions, offset: number) => {
      const { data } = await askForObject({ llm, usage: aiUsageWriter }, { feature: 'question_paper_read', actorId }, { schema: RepeatsSchema, name: 'repeats', system: REPEATS_PROMPT, user: repeatsRequest(some), reasoningEffort: 'medium', timeoutMs: 300_000 })
      return data.repeats.map((r) => ({ ...r, n: r.n + offset, same_as: r.same_as + offset }))
    }
    const refused = (err: unknown) => err instanceof LlmContentFilterError
    try {
      return await ask(questions, 0)
    } catch (err) {
      if (!refused(err)) throw err
    }
    // Refused as a whole: look inside small pieces, side by side. A piece still refused keeps its questions.
    const pieces = Array.from({ length: Math.ceil(questions.length / PIECE) }, (_, i) => i * PIECE)
    const found = await Promise.all(pieces.map((at) => ask(questions.slice(at, at + PIECE), at).catch((err) => (refused(err) ? [] : Promise.reject(err)))))
    return found.flat()
  },
}
