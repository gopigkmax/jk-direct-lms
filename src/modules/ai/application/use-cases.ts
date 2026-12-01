import type { z } from 'zod'
import type { AiUsageWriter, Llm, LlmRequest } from './ports'

/**
 * The two calls features make. Each one meters itself: every model call writes
 * an `ai_usage` row (feature, who, model, tokens, latency), so "what is AI
 * costing us, and for what" is one query — not a guess from the provider bill.
 *
 *   const { data } = await askForObject(
 *     { llm, usage: aiUsageWriter },
 *     { feature: 'invoice_extract', actorId: session.user?.id ?? null },
 *     { schema: Invoice, name: 'invoice', system: 'Read this invoice…', user: '', files: [file] },
 *   )
 *
 * Put prompts and schemas in the FEATURE's own module (`modules/<ctx>/domain`),
 * not here — this module is plumbing.
 */

export interface AiDeps {
  llm: Llm
  usage: AiUsageWriter
}

export interface AiCallContext {
  feature: string
  actorId: string | null
}

export async function askForText(deps: AiDeps, ctx: AiCallContext, request: LlmRequest) {
  const result = await deps.llm.text(request)
  await deps.usage.record({ ...ctx, usage: result.usage })
  return result
}

export async function askForObject<S extends z.ZodType>(
  deps: AiDeps,
  ctx: AiCallContext,
  request: LlmRequest & { schema: S; name: string },
) {
  const result = await deps.llm.object(request)
  await deps.usage.record({ ...ctx, usage: result.usage })
  return result
}
