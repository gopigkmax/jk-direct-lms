/**
 * Lets the MetaBuilder chat sign people in with THIS app's sign-in, so nobody has
 * to sign in to MetaBuilder a second time.
 *
 * The widget calls this when it needs to sign someone in and trades the token
 * with MetaBuilder for a chat session. The token comes from the Clerk JWT template
 * "metabuilder" (60s, `aud: metabuilder-widget`, email + email_verified) — never
 * the app's own session token, which stays with the app.
 *
 * - The session is read from `window.Clerk` WHEN CALLED: the widget may hold this
 *   function for hours, and a captured session would go stale.
 * - `skipCache`: MetaBuilder accepts each token once, and Clerk otherwise returns
 *   the same cached token for about a minute — a second sign-in in that window
 *   (two tabs, a quick reload) would be turned away.
 * - Any failure is "no token": the chat then falls back to its own sign-in.
 */
export const METABUILDER_TOKEN_TEMPLATE = 'metabuilder'

type ClerkWithSession = {
  session?: {
    getToken: (options?: { template?: string; skipCache?: boolean }) => Promise<string | null>
  } | null
}

export async function getMetaBuilderChatToken(): Promise<string | null> {
  const clerk = (globalThis as { Clerk?: ClerkWithSession }).Clerk
  if (!clerk?.session) return null
  try {
    return await clerk.session.getToken({ template: METABUILDER_TOKEN_TEMPLATE, skipCache: true })
  } catch {
    return null
  }
}
