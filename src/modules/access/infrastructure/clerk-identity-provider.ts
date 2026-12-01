import 'server-only'
import { clerkClient } from '@clerk/nextjs/server'
import type { IdentityProvider } from '../application/ports'

/**
 * Clerk as the sign-in provider: create a password-less account for an email
 * if none exists. Clerk marks emails created this way as verified, so a Google
 * sign-in with the same address links to this account instead of failing as a
 * duplicate. Clerk sends nothing to the person.
 */
export const clerkIdentityProvider: IdentityProvider = {
  async ensureUser(email) {
    const client = await clerkClient()
    const found = await client.users.getUserList({ emailAddress: [email], limit: 1 })
    if (found.data.length > 0) return
    await client.users.createUser({ emailAddress: [email], skipPasswordRequirement: true })
  },
}
