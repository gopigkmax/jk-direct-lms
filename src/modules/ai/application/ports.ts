import type { z } from 'zod'
import type { LlmFile } from '../domain/files'

/**
 * AI ports. The model sits behind `Llm` so use-cases can be tested with a fake
 * and the provider swapped without touching features. OpenAI is the default
 * adapter (infrastructure/openai-llm.ts).
 */

export interface LlmUsage {
  model: string
  inputTokens: number
  outputTokens: number
  latencyMs: number
}

export interface LlmRequest {
  /** What the model is and how it should behave. */
  system: string
  /** The person's input, or the text to work on. */
  user: string
  /** Optional PDFs/images for the model to read alongside `user`. */
  files?: LlmFile[]
  /** Override the default model for one call. */
  model?: string
  /** How hard a reasoning model thinks before answering (slower, more careful). Default: the model's own. */
  reasoningEffort?: 'low' | 'medium' | 'high'
  /** Longest this one call may take, for slow careful reads (default: the client's 3 minutes). */
  timeoutMs?: number
}

export interface Llm {
  /** Free-form text back. */
  text(request: LlmRequest): Promise<{ text: string; usage: LlmUsage }>
  /**
   * A typed, schema-validated object back. Schema rules (OpenAI strict mode):
   * every field is required — use `.nullable()` for "may be missing", never
   * `.optional()`. Tell the model to return null rather than guess.
   */
  object<S extends z.ZodType>(
    request: LlmRequest & { schema: S; /** snake_case, e.g. 'invoice' */ name: string },
  ): Promise<{ data: z.infer<S>; usage: LlmUsage }>
}

export interface AiUsageEntry {
  /** Which feature made the call — a stable snake_case key, e.g. 'invoice_extract'. */
  feature: string
  /** `app_user.id` of who asked; null for system work. */
  actorId: string | null
  usage: LlmUsage
}

export interface AiUsageWriter {
  record(entry: AiUsageEntry): Promise<void>
}

/** The model stopped before finishing its answer. `reason` is the provider's (its output limit, or its content filter). */
export class LlmIncompleteError extends Error {
  constructor(
    name: string,
    readonly reason: string,
    outputTokens = 0,
    reasoningTokens = 0,
  ) {
    super(`The model returned no ${name} (incomplete: ${reason}, ${outputTokens} output tokens, ${reasoningTokens} of them reasoning)`)
    this.name = 'LlmIncompleteError'
  }
}

/**
 * The provider's safety filter blocked the request or the answer. Real PSC material does this (the wording of
 * child-protection law, for one), so anything that reads in batches must work around it, not just fail.
 */
export class LlmContentFilterError extends LlmIncompleteError {
  constructor(name: string) {
    super(name, 'content_filter')
    this.name = 'LlmContentFilterError'
  }
}

/** Neither Azure OpenAI nor OPENAI_API_KEY is set in this environment → `jsonError` answers 503. */
export class AiNotConfiguredError extends Error {
  constructor(message = 'AI is not configured (set AZURE_OPENAI_ENDPOINT + AZURE_OPENAI_DEPLOYMENT, or OPENAI_API_KEY)') {
    super(message)
    this.name = 'AiNotConfiguredError'
  }
}
