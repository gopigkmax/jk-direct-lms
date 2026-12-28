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
        toStructuredText: () => ({ asText: () => mocks.texts[i] }),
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
    expect(asked().map(pagesOf)).toEqual([[1, 2, 3, 4, 10], [5, 6, 7, 8, 10], [9, 10]])
    expect(asked()[0].user).toContain('do not copy any question from it')
    expect(asked()[2].user).not.toContain('do not copy')
  })

  it('tells every group a key it could copy out', async () => {
    mocks.texts = ['', '', '', '', '1. A\n2. B\n3. C\n4. D\n5. A']
    await aiQuestionPaperReader.read({ label: 'x', file }, null)
    expect(asked().map(pagesOf)).toEqual([[1, 2, 3, 4], [5]])
    expect(asked().every((a) => a.user.includes('1-A 2-B 3-C 4-D 5-A'))).toBe(true)
  })

  it('names a page that could not be read at all', async () => {
    mocks.texts = ['', '', '']
    mocks.ask.mockImplementation(async (_d, _m, a: Asked) => {
      if (pagesOf(a).includes(2)) throw new LlmIncompleteError('paper', 'max_output_tokens')
      return answer(a)
    })
    await expect(aiQuestionPaperReader.read({ label: 'x', file }, null)).rejects.toThrow(/could not read page 2/)
  })
})
