import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LlmIncompleteError } from '@/modules/ai/application/ports'

const mocks = vi.hoisted(() => ({ ask: vi.fn(), texts: [] as string[] }))
vi.mock('@/modules/ai/application/use-cases', () => ({ askForObject: mocks.ask }))
vi.mock('@/modules/ai/infrastructure/openai-llm', () => ({ llm: {} }))
vi.mock('@/modules/ai/infrastructure/prisma-ai-usage', () => ({ aiUsageWriter: {} }))
vi.mock('@/modules/mentorship/infrastructure/notes-files', () => ({ fetchObjectBytes: vi.fn(), loadLlmFile: vi.fn() }))
// A "page image" here is just its page number.
vi.mock('sharp', () => ({ default: (b: Buffer) => ({ jpeg: () => ({ toBuffer: async () => b }) }) }))
vi.mock('mupdf', () => ({
  Matrix: { scale: () => null },
  ColorSpace: { DeviceRGB: null },
  Document: {
    openDocument: () => ({
      countPages: () => mocks.texts.length,
      loadPage: (i: number) => ({
        getBounds: () => [0, 0, 100, 100],
        toPixmap: () => ({ asPNG: () => new Uint8Array([i + 1]) }),
        toStructuredText: () => ({ asText: () => mocks.texts[i], asJSON: () => '{"blocks":[]}' }),
      }),
    }),
  },
}))

import { aiQuestionPaperReader } from './ai-paper-reader'

const file = { bytes: new Uint8Array([1]), contentType: 'application/pdf', fileName: 'p.pdf' }
type Asked = { user: string; files: { fileName: string }[] }
const asked = () => mocks.ask.mock.calls.map((c) => c[2] as Asked)
const pagesOf = (a: Asked) => a.files.map((f) => Number(/\d+/.exec(f.fileName)![0]))
const question = (page: number) => ({ text: `from page ${page}`, options: ['a', 'b', 'c', 'd'], correct_index: 0, explanation: null, number: 1 })
const answer = (a: Asked) => ({ data: { questions: [question(pagesOf(a)[0])], duration_minutes: null, paper_code: null, booklet_code: null } })

describe('reading an uploaded question paper', () => {
  beforeEach(() => {
    mocks.ask.mockReset()
    mocks.ask.mockImplementation(async (_d, _m, a: Asked) => answer(a))
  })

  it('reads a long paper in groups and keeps questions whose numbers start again', async () => {
    mocks.texts = Array(10).fill('')
    const out = await aiQuestionPaperReader.read({ label: 'x', file }, null)
    expect(out.questions.map((q) => q.text)).toEqual(['from page 1', 'from page 5', 'from page 9'])
  })

  it('shows every group the last page when the key cannot be copied out', async () => {
    mocks.texts = Array(10).fill('')
    await aiQuestionPaperReader.read({ label: 'x', file }, null)
    expect(asked().map(pagesOf)).toEqual([[1, 2, 3, 4, 5, 10], [5, 6, 7, 8, 9, 10], [9, 10]])
    expect(asked()[0].user).toContain('do not copy any question from it')
    expect(asked()[2].user).not.toContain('do not copy')
  })

  it('applies a key it could copy out by number, and never sends it to the AI', async () => {
    mocks.texts = ['', '', '', '', '1. A\n2. B\n3. C\n4. D\n5. A']
    mocks.ask.mockResolvedValue({ data: { questions: [1, 2, 3, 4, 5].map((n) => ({ ...question(n), text: `question ${n}`, number: n, correct_index: null })), duration_minutes: null, paper_code: null, booklet_code: null } })
    const out = await aiQuestionPaperReader.read({ label: 'x', file }, null)
    expect(out.questions.map((q) => q.correct_index)).toEqual([0, 1, 2, 3, 0])
    // The page of answers is left out too.
    expect(asked().map(pagesOf)).toEqual([[1, 2, 3, 4]])
    expect(asked()[0].user).not.toMatch(/1\W+A/)
  })

  it('looks again for a number that was passed over, and says when it still is not there', async () => {
    mocks.texts = Array(8).fill('')
    const numbered = (n: number) => ({ ...question(n), text: `question ${n}`, number: n })
    const reply = (ns: number[]) => ({ data: { questions: ns.map(numbered), duration_minutes: null, paper_code: null, booklet_code: null } })
    mocks.ask.mockImplementation(async (_d, _m, a: Asked) => (a.user.includes('Copy ONLY') ? reply([4]) : pagesOf(a)[0] === 1 ? reply([1, 2, 3, 5]) : reply([6, 8, 9])))
    const out = await aiQuestionPaperReader.read({ label: 'x', file }, null)
    expect(out.questions.map((q) => q.number)).toEqual([1, 2, 3, 4, 5, 6, 8, 9])
    expect(out.notRead).toEqual([7])
    expect(asked().filter((a) => a.user.includes('Copy ONLY')).map((a) => [pagesOf(a)[0], /ages: ([\d, ]+)\./.exec(a.user)![1]])).toEqual([[1, '4'], [5, '7']])
  })

  it('never looks for a question on the page of answers', async () => {
    // Question 7's number is not in the text of its own page; the answer table, one cell a line, carries the run on.
    mocks.texts = ['1. a\n2. a\n3. a\n4. a\n5. a\n6. a', '', '', '', '', '', '', '', [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `${n}.\nA`).join('\n')]
    const numbered = (n: number) => ({ ...question(n), text: `question ${n}`, number: n })
    const reply = (ns: number[]) => ({ data: { questions: ns.map(numbered), duration_minutes: null, paper_code: null, booklet_code: null } })
    mocks.ask.mockImplementation(async (_d, _m, a: Asked) => (a.user.includes('Copy ONLY') ? reply([7]) : pagesOf(a)[0] === 1 ? reply([1, 2, 3, 4, 5, 6]) : reply([8])))
    const out = await aiQuestionPaperReader.read({ label: 'x', file }, null)
    expect(out.questions.map((q) => q.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('refuses a file with more pages than it reads, instead of dropping the rest', async () => {
    mocks.texts = Array(61).fill('')
    await expect(aiQuestionPaperReader.read({ label: 'x', file }, null)).rejects.toThrow('61 pages')
    expect(mocks.ask).not.toHaveBeenCalled()
  })

  it('keeps the paper when the second look fails', async () => {
    mocks.texts = Array(2).fill('')
    mocks.ask.mockImplementation(async (_d, _m, a: Asked) => {
      if (a.user.includes('Copy ONLY')) throw new Error('timed out')
      return { data: { questions: [1, 2, 4].map((n) => ({ ...question(n), number: n })), duration_minutes: null, paper_code: null, booklet_code: null } }
    })
    const out = await aiQuestionPaperReader.read({ label: 'x', file }, null)
    expect(out.questions).toHaveLength(3)
    expect(out.notRead).toEqual([3])
  })

  it('keeps the rest and names a page that could not be read at all', async () => {
    mocks.texts = ['', '', '']
    mocks.ask.mockImplementation(async (_d, _m, a: Asked) => {
      if (pagesOf(a).includes(2)) throw new LlmIncompleteError('paper', 'max_output_tokens')
      return answer(a)
    })
    const out = await aiQuestionPaperReader.read({ label: 'x', file }, null)
    expect(out.questions.length).toBeGreaterThan(0)
    expect(out.unread).toEqual([2])
  })

  it('fails only when no page could be read', async () => {
    mocks.texts = ['', '']
    mocks.ask.mockRejectedValue(new LlmIncompleteError('paper', 'max_output_tokens'))
    await expect(aiQuestionPaperReader.read({ label: 'x', file }, null)).rejects.toThrow(/could not read/)
  })
})
