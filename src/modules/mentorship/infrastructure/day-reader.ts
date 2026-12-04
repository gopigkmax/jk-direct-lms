import 'server-only'
import { aiConfigured } from '@/modules/ai/infrastructure/openai-llm'
import type { DayContentReader } from '../application/ports'
import { offlineDayContent } from '../domain/local-day-content'
import { aiDayReader } from './ai-day-reader'

/** Without a key nothing can read handwriting, so this only names the day from the file name. */
export const offlineDayReader: DayContentReader = {
  async read(files) {
    return offlineDayContent(files[0]?.fileName ?? '')
  },
}

/** The AI reads the notes when AI is configured (Azure OpenAI or OpenAI); until then the offline reader names the day. */
export const dayReader: DayContentReader = {
  read: (files, actorId) => (aiConfigured() ? aiDayReader.read(files, actorId) : offlineDayReader.read(files, actorId)),
}
