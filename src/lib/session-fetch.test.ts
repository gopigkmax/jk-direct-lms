import { describe, expect, it, vi } from 'vitest'
import { SIGNED_OUT_HEADER, fetchKeepingSession } from './session-fetch'

const out = () => new Response('{}', { status: 401, headers: { [SIGNED_OUT_HEADER]: '1' } })

describe('fetchKeepingSession', () => {
  it('renews an expired session and sends the request again, once', async () => {
    const plain = vi.fn().mockResolvedValueOnce(out()).mockResolvedValueOnce(new Response('ok'))
    const init = { method: 'POST', body: 'x' }
    expect((await fetchKeepingSession(plain, 'https://app.test', async () => true)('/api/a', init)).status).toBe(200)
    expect(plain.mock.calls).toEqual([['/api/a', init], ['/api/a', init]])
  })
  it('gives the answer back when the person is really signed out', async () => {
    const plain = vi.fn().mockImplementation(async () => out())
    expect((await fetchKeepingSession(plain, 'https://app.test', async () => false)('/api/a')).status).toBe(401)
    expect(plain).toHaveBeenCalledTimes(1)
  })
  it('never repeats a request a route answered, or one to another site', async () => {
    const renew = vi.fn(async () => true)
    await fetchKeepingSession(vi.fn(async () => new Response('', { status: 401 })), 'https://app.test', renew)('/api/a')
    await fetchKeepingSession(vi.fn(async () => out()), 'https://app.test', renew)('https://other.test/api/a')
    expect(renew).not.toHaveBeenCalled()
  })
})
