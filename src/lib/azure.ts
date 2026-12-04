import 'server-only'
import { DefaultAzureCredential, type TokenCredential } from '@azure/identity'

/**
 * The app's Microsoft Entra ID sign-in, shared by every Azure client (Blob
 * Storage, Azure OpenAI). No account keys anywhere.
 *
 * DefaultAzureCredential tries, in order, what fits where the app runs:
 *   - Railway / any host outside Azure: an app registration, from
 *     AZURE_TENANT_ID + AZURE_CLIENT_ID + AZURE_CLIENT_SECRET (declared in env.ts;
 *     the SDK reads them itself)
 *   - Azure App Service / Container Apps: the managed identity
 *   - a developer machine: the `az login` session
 *
 * Created lazily (never at import) and memoized on globalThis, so builds and
 * tests that never touch Azure don't construct it, and hot reload doesn't leak it.
 */
const g = globalThis as unknown as { azureCredential?: TokenCredential }

export function azureCredential(): TokenCredential {
  return (g.azureCredential ??= new DefaultAzureCredential())
}
