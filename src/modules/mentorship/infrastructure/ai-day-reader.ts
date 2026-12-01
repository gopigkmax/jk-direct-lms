import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import type { DayContentReader } from '../application/ports'
import { DAY_CONTENT_SYSTEM_PROMPT, DayContentSchema, normalizeDayContent } from '../domain/day-content'

/** Reads a day's handwritten notes with the AI module: topic, key facts, quick check. */
export const aiDayReader: DayContentReader = {
  async read(file, actorId) {
    const { data } = await askForObject(
      { llm, usage: aiUsageWriter },
      { feature: 'smart_topic_day', actorId },
      {
        schema: DayContentSchema,
        name: 'smart_topic_day',
        system: DAY_CONTENT_SYSTEM_PROMPT,
        user: 'Read these handwritten notes and produce the topic, key facts and quick check.',
        files: [file],
      },
    )
    return normalizeDayContent(data)
  },
}
