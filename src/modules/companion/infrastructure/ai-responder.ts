import 'server-only'
import { askForText } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import type { CompanionResponder } from '../application/ports'

/** Mithra's replies. Metered in `ai_usage` as `companion_chat`. No AI configured → AiNotConfiguredError (503). */
export const aiResponder: CompanionResponder = {
  async reply({ system, user, files }, actorId) {
    const { text } = await askForText({ llm, usage: aiUsageWriter }, { feature: 'companion_chat', actorId }, { system, user, files, reasoningEffort: 'low', timeoutMs: 90_000 })
    return text
  },
}
