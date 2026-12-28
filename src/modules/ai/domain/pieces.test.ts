import { describe, expect, it, vi } from 'vitest'
import { waitOutRateLimit } from './pieces'

const busy = Object.assign(new Error('too many'), { status: 429 })

describe('waiting out the AI service’s limit', () => {
  it('asks again until it answers', async () => {
    const call = vi.fn().mockRejectedValueOnce(busy).mockRejectedValueOnce(busy).mockResolvedValue('ok')
    expect(await waitOutRateLimit(call, [1, 1, 1])).toBe('ok')
    expect(call).toHaveBeenCalledTimes(3)
  })

  it('gives up after the last wait, and never repeats another error', async () => {
    const always = vi.fn().mockRejectedValue(busy)
    await expect(waitOutRateLimit(always, [1, 1])).rejects.toBe(busy)
    expect(always).toHaveBeenCalledTimes(3)
    const broken = vi.fn().mockRejectedValue(new Error('broken'))
    await expect(waitOutRateLimit(broken, [1, 1])).rejects.toThrow('broken')
    expect(broken).toHaveBeenCalledOnce()
  })
})
