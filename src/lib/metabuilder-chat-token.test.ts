import { afterEach, describe, expect, it, vi } from 'vitest'
import { getMetaBuilderChatToken } from './metabuilder-chat-token'

const g = globalThis as { Clerk?: unknown }

afterEach(() => {
  delete g.Clerk
})

describe('getMetaBuilderChatToken', () => {
  it('asks Clerk for a fresh token from the metabuilder template', async () => {
    const getToken = vi.fn(async () => 'jwt')
    g.Clerk = { session: { getToken } }
    expect(await getMetaBuilderChatToken()).toBe('jwt')
    expect(getToken).toHaveBeenCalledWith({ template: 'metabuilder', skipCache: true })
  })

  it('reads the session when called, not when the getter was handed over', async () => {
    const getter = getMetaBuilderChatToken
    expect(await getter()).toBeNull()
    g.Clerk = { session: { getToken: async () => 'later' } }
    expect(await getter()).toBe('later')
  })

  it('turns no session or a Clerk error into "no token"', async () => {
    g.Clerk = { session: null }
    expect(await getMetaBuilderChatToken()).toBeNull()
    g.Clerk = {
      session: {
        getToken: async () => {
          throw new Error('offline')
        },
      },
    }
    expect(await getMetaBuilderChatToken()).toBeNull()
  })
})
