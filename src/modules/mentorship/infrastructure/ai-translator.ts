import 'server-only'
import { askForObject } from '@/modules/ai/application/use-cases'
import { llm } from '@/modules/ai/infrastructure/openai-llm'
import { aiUsageWriter } from '@/modules/ai/infrastructure/prisma-ai-usage'
import type { QuestionAi } from '../application/ports'
import { SORT_PROMPT, SortSchema, TRANSLATE_CHECK_PROMPT, TRANSLATE_PROMPT, TranslationCheckSchema, TranslationSchema, checkRequest, readSort, readTranslation, sortRequest, translateRequest } from '../domain/translation'

const PASS_TIMEOUT_MS = 4 * 60_000
const deps = { llm, usage: aiUsageWriter }

/** Two languages (a translation, then a strict second read of it) and topic sorting, with the AI module. */
export const aiQuestionAi: QuestionAi = {
  async translate(questions, actorId) {
    const draft = await askForObject(deps, { feature: 'smart_topic_translate', actorId }, {
      schema: TranslationSchema,
      name: 'translation',
      system: TRANSLATE_PROMPT,
      user: translateRequest(questions),
      reasoningEffort: 'medium',
      timeoutMs: PASS_TIMEOUT_MS,
    })
    const checked = await askForObject(deps, { feature: 'smart_topic_translate_check', actorId }, {
      schema: TranslationCheckSchema,
      name: 'translation_check',
      system: TRANSLATE_CHECK_PROMPT,
      user: checkRequest(questions, draft.data),
      reasoningEffort: 'medium',
      timeoutMs: PASS_TIMEOUT_MS,
    })
    return readTranslation(questions, checked.data)
  },

  async sort(topics, questions, actorId) {
    const out = await askForObject(deps, { feature: 'smart_topic_sort', actorId }, {
      schema: SortSchema,
      name: 'topic_sort',
      system: SORT_PROMPT,
      user: sortRequest(topics, questions),
      reasoningEffort: 'medium',
      timeoutMs: PASS_TIMEOUT_MS,
    })
    return readSort(questions.length, topics, out.data)
  },
}
