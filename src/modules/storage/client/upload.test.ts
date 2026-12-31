import { describe, expect, it } from 'vitest'
import { sendEach } from './upload'

const file = (name: string) => new File(['x'], name)
const badOnes = async (f: File) => {
  if (f.name.startsWith('bad')) throw new Error('This photo could not be opened.')
}

describe('sendEach', () => {
  it('sends every file even when one in the middle fails, and names the one left out', async () => {
    const sent: string[] = []
    const steps: number[] = []
    const answer = await sendEach([file('1.jpg'), file('bad.jpg'), file('3.jpg')], async (f) => { await badOnes(f); sent.push(f.name) }, (n) => steps.push(n))
    expect(sent).toEqual(['1.jpg', '3.jpg'])
    expect(steps).toEqual([1, 2, 3])
    expect(answer).toBe('1 of 3 not uploaded: bad.jpg. This photo could not be opened.')
  })

  it('says nothing when all went, and only the reason for a single file', async () => {
    expect(await sendEach([file('1.jpg')], badOnes, () => {})).toBeNull()
    expect(await sendEach([file('bad.jpg')], badOnes, () => {})).toBe('This photo could not be opened.')
  })
})
