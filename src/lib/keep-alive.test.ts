import { describe, expect, it, vi } from 'vitest'
import { ConnectionLostError, keepAliveJson, readKeptAlive } from './keep-alive'

const onError = (err: unknown) => Response.json({ error: (err as Error).message }, { status: 409 })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe('an answer that keeps its connection alive', () => {
  it('sends spaces while the work runs, then the real status and body', async () => {
    const res = keepAliveJson(async () => {
      await wait(60)
      return Response.json({ added: 3 }, { status: 201 })
    }, onError, 10)
    const text = await res.clone().text()
    expect(text).toMatch(/^ {2,}\{/)
    expect(await readKeptAlive(Promise.resolve(res))).toEqual({ ok: true, status: 201, body: { added: 3 } })
  })

  it('carries an error, thrown at any point, as an error', async () => {
    const res = keepAliveJson(() => Promise.reject(new Error('locked')), onError)
    expect(await readKeptAlive(Promise.resolve(res))).toEqual({ ok: false, status: 409, body: { error: 'locked' } })
  })

  it('finishes the work when the person leaves', async () => {
    const finished = vi.fn()
    const res = keepAliveJson(async () => {
      await wait(40)
      finished()
      return Response.json({})
    }, onError, 5)
    await res.body!.cancel()
    await wait(80)
    expect(finished).toHaveBeenCalledOnce()
  })

  it('reads a plain refusal sent before the work began', async () => {
    const res = Response.json({ error: 'Please sign in' }, { status: 401 })
    expect(await readKeptAlive(Promise.resolve(res))).toEqual({ ok: false, status: 401, body: { error: 'Please sign in' } })
  })

  it('tells a lost connection apart from an error', async () => {
    await expect(readKeptAlive(Promise.reject(new TypeError('Failed to fetch')))).rejects.toBeInstanceOf(ConnectionLostError)
    await expect(readKeptAlive(Promise.resolve(new Response('   ')))).rejects.toBeInstanceOf(ConnectionLostError)
  })
})
