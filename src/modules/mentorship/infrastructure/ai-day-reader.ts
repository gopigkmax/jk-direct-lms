import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import type { DayContentReader } from '../application/ports'
import { DAY_CONTENT_CHECK_PROMPT, DAY_CONTENT_SYSTEM_PROMPT, DayContentSchema, draftCheckRequest, normalizeDayContent } from '../domain/day-content'

/** One careful pass over long handwritten notes can take a few minutes. */
const PASS_TIMEOUT_MS = 6 * 60_000

/**
 * Reads ALL of a day's handwritten notes with the AI module, in two careful passes: a first draft of the
 * topic, 5 key facts and 5 fill-in-the-blank questions, then a strict second read of the notes that checks
 * every fact and answer against them and fixes or replaces anything they do not say.
 */
export const aiDayReader: DayContentReader = {
  async read(files, actorId) {
    const deps = { llm, usage: aiUsageWriter }
    const names = files.map((f, i) => `${i + 1}. ${f.fileName}`).join('\n')
    const draft = await askForObject(deps, { feature: 'smart_topic_day', actorId }, {
      schema: DayContentSchema,
      name: 'smart_topic_day',
      system: DAY_CONTENT_SYSTEM_PROMPT,
      user: `These ${files.length} file(s) are the notes for ONE day, in order:\n${names}\nRead every page of every file, then write the day's content.`,
      files,
      reasoningEffort: 'high',
      timeoutMs: PASS_TIMEOUT_MS,
    })
    const checked = await askForObject(deps, { feature: 'smart_topic_day_check', actorId }, {
      schema: DayContentSchema,
      name: 'smart_topic_day',
      system: DAY_CONTENT_CHECK_PROMPT,
      user: `The notes for the day are attached (${files.length} file(s)).\n${draftCheckRequest(draft.data)}`,
      files,
      reasoningEffort: 'high',
      timeoutMs: PASS_TIMEOUT_MS,
    })
    return normalizeDayContent(checked.data)
  },
}
