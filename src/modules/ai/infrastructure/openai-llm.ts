import 'server-only'
import OpenAI from 'openai'
import { zodTextFormat } from 'openai/helpers/zod'
import type { z } from 'zod'
import { env } from '@/env'
import { AiNotConfiguredError, type Llm, type LlmRequest, type LlmUsage } from '../application/ports'
import { fileInputKind, normalizeFileType, type LlmFile } from '../domain/files'

/**
 * OpenAI adapter — the Responses API, with strict structured output for
 * `object()`. One client per process, created lazily so this module imports
 * fine with no key set (a call then throws AiNotConfiguredError → 503).
 *
 * `store: false`: client data is not retained on OpenAI's side for later
 * retrieval. The model is OPENAI_MODEL (per-call override via `request.model`).
 */
let client: OpenAI | null = null
function getClient(): OpenAI {
  if (!env.OPENAI_API_KEY) throw new AiNotConfiguredError()
  // Reading a multi-page scanned PDF can take a minute; allow more than the default.
  if (!client) client = new OpenAI({ apiKey: env.OPENAI_API_KEY, timeout: 180_000, maxRetries: 1 })
  return client
}

export const aiConfigured = (): boolean => Boolean(env.OPENAI_API_KEY)

function fileContent(file: LlmFile) {
  const type = normalizeFileType(file.contentType, file.fileName)
  const b64 = Buffer.from(file.bytes).toString('base64')
  if (fileInputKind(file) === 'image') {
    return { type: 'input_image' as const, image_url: `data:${type};base64,${b64}`, detail: 'high' as const }
  }
  return {
    type: 'input_file' as const,
    filename: file.fileName || 'document.pdf',
    file_data: `data:application/pdf;base64,${b64}`,
  }
}

function input(request: LlmRequest) {
  const files = (request.files ?? []).map(fileContent)
  const text = request.user.trim() ? [{ type: 'input_text' as const, text: request.user }] : []
  return [{ role: 'user' as const, content: [...text, ...files] }]
}

function usageOf(
  response: { model?: string; usage?: { input_tokens: number; output_tokens: number } | null },
  model: string,
  started: number,
): LlmUsage {
  return {
    model: response.model ?? model,
    inputTokens: response.usage?.input_tokens ?? 0,
    outputTokens: response.usage?.output_tokens ?? 0,
    latencyMs: Date.now() - started,
  }
}

export class OpenAiLlm implements Llm {
  constructor(private readonly defaultModel?: string) {}

  private model(request: LlmRequest): string {
    return request.model ?? this.defaultModel ?? env.OPENAI_MODEL
  }

  async text(request: LlmRequest) {
    const model = this.model(request)
    const started = Date.now()
    const response = await getClient().responses.create({
      model,
      instructions: request.system,
      input: input(request),
      store: false,
    })
    return { text: response.output_text, usage: usageOf(response, model, started) }
  }

  async object<S extends z.ZodType>(request: LlmRequest & { schema: S; name: string }) {
    const model = this.model(request)
    const started = Date.now()
    const response = await getClient().responses.parse({
      model,
      instructions: request.system,
      input: input(request),
      text: { format: zodTextFormat(request.schema, request.name) },
      store: false,
    })
    const data = response.output_parsed as z.infer<S> | null
    if (data == null) {
      throw new Error(`The model returned no ${request.name} (status ${response.status ?? 'unknown'})`)
    }
    return { data, usage: usageOf(response, model, started) }
  }
}

export const llm: Llm = new OpenAiLlm()
