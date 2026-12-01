'use client'

import { useEffect } from 'react'
import Script from 'next/script'
import { useUser } from '@clerk/nextjs'
import { env } from '@/env'
import { getMetaBuilderChatToken } from '@/lib/metabuilder-chat-token'

/**
 * Embeds the MetaBuilder build-collaboration chat widget and bridges the signed-in
 * user's identity to it. The widget is the channel through which a MetaBuilder
 * build session collaborates on this app.
 *
 * - The widget is audience-gated ("builders only"): it stays hidden until an
 *   identity is pushed via `window.MetaBuilderChat.identify(...)`.
 * - Renders nothing (and loads no script) until NEXT_PUBLIC_METABUILDER_BUILDER_ID
 *   is set, so a plain client deployment carries no widget. The widget throws on
 *   boot without `data-builder-id`, so there is no half-loaded state.
 * - Identity is PUSHED via `identify()` — the only mechanism that works for a
 *   Clerk app. Never configure a cookie "identity recipe" in MetaBuilder for it:
 *   Clerk's `__session` cookie is a JWT with no email claim, and a recipe that
 *   reads it makes the widget sign the person out of the chat on every load.
 * - It also hands over `getToken` (see lib/metabuilder-chat-token), so a person
 *   signed in here is signed in to the chat too — no second MetaBuilder login.
 *   Inert until the Clerk "metabuilder" JWT template exists and the builder's
 *   host_sso_issuer is set (AGENTS.md → MetaBuilder integration).
 * - Tapping a notification opens `?mb_ticket=<id>` (see src/modules/push); the
 *   widget reads that on load and opens the chat on that request.
 */
type ChatIdentity = {
  email?: string | null
  getToken?: (() => Promise<string | null>) | null
}

declare global {
  interface Window {
    MetaBuilderChat?: {
      identify?: (identity: ChatIdentity) => void
      q?: Array<[string, unknown]>
    }
  }
}

export function MetaBuilderChat() {
  const builderId = env.NEXT_PUBLIC_METABUILDER_BUILDER_ID
  const src = builderId ? env.NEXT_PUBLIC_METABUILDER_CHAT_SRC : ''
  const { isLoaded, isSignedIn, user } = useUser()

  useEffect(() => {
    if (!src || !isLoaded) return
    const email = isSignedIn ? (user?.primaryEmailAddress?.emailAddress ?? null) : null
    const identity: ChatIdentity = { email, getToken: email ? getMetaBuilderChatToken : null }
    // Queue identity if the widget hasn't finished booting yet.
    const w = window
    if (w.MetaBuilderChat?.identify) {
      w.MetaBuilderChat.identify(identity)
    } else {
      w.MetaBuilderChat = w.MetaBuilderChat ?? { q: [] }
      w.MetaBuilderChat.q?.push(['identify', identity])
    }
  }, [src, isLoaded, isSignedIn, user])

  if (!src) return null
  return (
    <Script
      src={src}
      data-metabuilder-chat=""
      data-builder-id={builderId}
      strategy="afterInteractive"
    />
  )
}
