import { describe, expect, it, vi } from 'vitest'
import { batched } from './batch'

describe('batched', () => {
  const rows = [{ who: 'a', n: 1 }, { who: 'b', n: 2 }, { who: 'a', n: 3 }]
  it('loads everything asked for together in one go, each caller getting their own', async () => {
    const load = vi.fn(async (ids: string[]) => rows.filter((r) => ids.includes(r.who)))
    const one = batched(load, (r) => r.who, (rs) => rs.map((r) => r.n))
    expect(await Promise.all([one('a'), one('b'), one('c'), one('a')])).toEqual([[1, 3], [2], [], [1, 3]])
    expect(load.mock.calls).toEqual([[['a', 'b', 'c']]])
  })
  it('asks again later, and passes a failure to every caller', async () => {
    const load = vi.fn(async () => rows)
    const one = batched(load, (r) => r.who, (rs) => rs.length)
    await one('a')
    await one('a')
    expect(load).toHaveBeenCalledTimes(2)
    load.mockRejectedValueOnce(new Error('down'))
    const out = await Promise.allSettled([one('a'), one('b')])
    expect(out.map((o) => o.status)).toEqual(['rejected', 'rejected'])
  })
})
