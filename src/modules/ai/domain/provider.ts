/**
 * Which AI service the app calls, decided from what is configured. Pure: the
 * infrastructure layer passes in what it read from env.
 *
 *   azure  — AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_DEPLOYMENT are both set
 *            (Azure OpenAI, Entra ID sign-in, no key)
 *   openai — OPENAI_API_KEY is set
 *   none   — neither → AI calls answer 503
 *
 * Azure wins when both are set: setting it is the deliberate switch.
 */
export type AiProvider = 'azure' | 'openai' | 'none'

export function pickAiProvider(c: {
  azureEndpoint: string | undefined
  azureDeployment: string | undefined
  openAiKey: string | undefined
}): AiProvider {
  if (c.azureEndpoint && c.azureDeployment) return 'azure'
  if (c.openAiKey) return 'openai'
  return 'none'
}

/**
 * The OpenAI-compatible (v1) base URL of an Azure OpenAI resource, from the
 * endpoint shown in the portal (`https://<name>.openai.azure.com/`). Tolerates a
 * trailing slash or an endpoint that already ends in `/openai/v1`.
 */
export function azureOpenAiBaseUrl(endpoint: string): string {
  const root = endpoint.trim().replace(/\/+$/, '').replace(/\/openai(\/v1)?$/, '')
  return `${root}/openai/v1/`
}
