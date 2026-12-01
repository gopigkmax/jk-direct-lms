import { describe, it, expect } from 'vitest'
import { z } from 'zod'
import type { AiUsageEntry, Llm } from './ports'
import { askForObject, askForText } from './use-cases'

const usage = { model: 'fake', inputTokens: 10, outputTokens: 5, latencyMs: 1 }
const llm: Llm = {
  text: async () => ({ text: 'hello', usage }),
  object: async ({ schema }) => ({ data: schema.parse({ total: 42 }), usage }),
}

function recorder() {
  const entries: AiUsageEntry[] = []
  return { entries, usage: { record: async (e: AiUsageEntry) => void entries.push(e) } }
}

describe('ai use-cases', () => {
  it('returns text and meters the call against the feature and person', async () => {
    const r = recorder()
    const out = await askForText({ llm, usage: r.usage }, { feature: 'summary', actorId: 'u1' }, { system: 's', user: 'u' })
    expect(out.text).toBe('hello')
    expect(r.entries).toEqual([{ feature: 'summary', actorId: 'u1', usage }])
  })

  it('returns a typed object and meters it', async () => {
    const r = recorder()
    const out = await askForObject(
      { llm, usage: r.usage },
      { feature: 'invoice_extract', actorId: null },
      { schema: z.object({ total: z.number() }), name: 'invoice', system: 's', user: 'u' },
    )
    expect(out.data.total).toBe(42)
    expect(r.entries[0].feature).toBe('invoice_extract')
  })

  it('does not meter a call that failed', async () => {
    const r = recorder()
    const failing: Llm = { ...llm, text: async () => Promise.reject(new Error('boom')) }
    await expect(askForText({ llm: failing, usage: r.usage }, { feature: 'x', actorId: null }, { system: '', user: '' })).rejects.toThrow('boom')
    expect(r.entries).toEqual([])
  })
})
