import 'server-only'
import OpenAI from 'openai'
import { zodTextFormat } from 'openai/helpers/zod'
import type { z } from 'zod'
import { getBearerTokenProvider } from '@azure/identity'
import { env } from '@/env'
import { azureCredential } from '@/lib/azure'
import { AiNotConfiguredError, LlmContentFilterError, LlmIncompleteError, type Llm, type LlmRequest, type LlmUsage } from '../application/ports'
import { fileInputKind, normalizeFileType, type LlmFile } from '../domain/files'
import { azureOpenAiBaseUrl, pickAiProvider } from '../domain/provider'

/**
 * OpenAI adapter — the Responses API, with strict structured output for
 * `object()`. One client per process, created lazily so this module imports
 * fine with nothing set (a call then throws AiNotConfiguredError → 503).
 *
 * Two services speak this same API (domain/provider.ts picks):
 *   - Azure OpenAI (AZURE_OPENAI_ENDPOINT + AZURE_OPENAI_DEPLOYMENT): with
 *     AZURE_OPENAI_API_KEY when it is set, else signed in with Entra ID (the SDK
 *     asks for a fresh token as needed). The model is the DEPLOYMENT name.
 *   - OpenAI (OPENAI_API_KEY): the model is OPENAI_MODEL.
 * Per-call override via `request.model`.
 *
 * `store: false`: client data is not retained by the provider for later retrieval.
 */
const provider = () =>
  pickAiProvider({
    azureEndpoint: env.AZURE_OPENAI_ENDPOINT,
    azureDeployment: env.AZURE_OPENAI_DEPLOYMENT,
    openAiKey: env.OPENAI_API_KEY,
  })

// Reading a multi-page scanned PDF can take a minute; allow more than the default.
const CLIENT_OPTIONS = { timeout: 180_000, maxRetries: 1 } as const

let client: OpenAI | null = null
function getClient(): OpenAI {
  if (client) return client
  switch (provider()) {
    case 'azure':
      client = new OpenAI({
        baseURL: azureOpenAiBaseUrl(env.AZURE_OPENAI_ENDPOINT!),
        apiKey: env.AZURE_OPENAI_API_KEY || getBearerTokenProvider(azureCredential(), 'https://cognitiveservices.azure.com/.default'),
        ...CLIENT_OPTIONS,
      })
      return client
    case 'openai':
      client = new OpenAI({ apiKey: env.OPENAI_API_KEY, ...CLIENT_OPTIONS })
      return client
    case 'none':
      throw new AiNotConfiguredError()
  }
}

export const aiConfigured = (): boolean => provider() !== 'none'

/** The model when a call names none: the Azure deployment, else OPENAI_MODEL. */
const defaultModelName = (): string => (provider() === 'azure' ? env.AZURE_OPENAI_DEPLOYMENT! : env.OPENAI_MODEL)

function fileContent(file: LlmFile) {
  const type = normalizeFileType(file.contentType, file.fileName)
  const b64 = Buffer.from(file.bytes).toString('base64')
  if (fileInputKind(file) === 'image') {
    return { type: 'input_image' as const, image_url: `data:${type};base64,${b64}`, detail: file.detail ?? ('high' as const) }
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

const reasoning = (request: LlmRequest) => (request.reasoningEffort ? { reasoning: { effort: request.reasoningEffort } } : {})
const callOptions = (request: LlmRequest) => (request.timeoutMs ? { timeout: request.timeoutMs } : undefined)

/** A blocked PROMPT comes back as a 400; a blocked ANSWER as an incomplete response. Both are one error here. */
async function unlessFiltered<T>(name: string, call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (err) {
    if (err instanceof OpenAI.APIError && err.code === 'content_filter') throw new LlmContentFilterError(name)
    throw err
  }
}

export class OpenAiLlm implements Llm {
  constructor(private readonly defaultModel?: string) {}

  private model(request: LlmRequest): string {
    return request.model ?? this.defaultModel ?? defaultModelName()
  }

  async text(request: LlmRequest) {
    const model = this.model(request)
    const started = Date.now()
    const response = await unlessFiltered('text', () =>
      getClient().responses.create(
        {
          model,
          instructions: request.system,
          input: input(request),
          store: false,
          ...reasoning(request),
        },
        callOptions(request),
      ),
    )
    if (response.status === 'incomplete' && response.incomplete_details?.reason === 'content_filter') throw new LlmContentFilterError('text')
    return { text: response.output_text, usage: usageOf(response, model, started) }
  }

  async object<S extends z.ZodType>(request: LlmRequest & { schema: S; name: string }) {
    const model = this.model(request)
    const started = Date.now()
    const format = zodTextFormat(request.schema, request.name)
    const response = await unlessFiltered(request.name, () =>
      getClient().responses.create(
        {
          model,
          instructions: request.system,
          input: input(request),
          text: { format },
          store: false,
          ...reasoning(request),
        },
        callOptions(request),
      ),
    )
    if (response.status === 'incomplete') {
      const why = response.incomplete_details?.reason ?? 'unknown'
      if (why === 'content_filter') throw new LlmContentFilterError(request.name)
      throw new LlmIncompleteError(request.name, why, response.usage?.output_tokens, response.usage?.output_tokens_details?.reasoning_tokens)
    }
    if (!response.output_text) {
      throw new Error(`The model returned no ${request.name} (status ${response.status ?? 'unknown'})`)
    }
    const data = format.$parseRaw(response.output_text) as z.infer<S>
    return { data, usage: usageOf(response, model, started) }
  }
}

export const llm: Llm = new OpenAiLlm()
