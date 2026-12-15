import { describe, expect, it, vi } from 'vitest'
import type { ReadPaper } from '../domain/paper-reading'
import type { PscRow } from '../domain/psc-list'
import type { ExamPaperRepository } from './ports'
import { importPscPapers, type PscImportDeps } from './psc-import'

const row = (kind: string, questionUrls: string[], keyUrls: string[]): PscRow => ({ post: 'CLERK - Revenue', details: 'Question Paper Code: 85/26 Date Of Test: 19-09-2026', kind, questionUrls, keyUrls })
const read: ReadPaper = {
  questions: Array.from({ length: 60 }, (_, i) => ({ text: `Q${i + 1}`, options: ['a', 'b', 'c', 'd'], correct_index: null, explanation: null, number: i + 1 })),
  duration_minutes: 90,
  paper_code: '85/26',
  booklet_code: 'A',
}
const keyText = `FINAL ANSWER KEY ${Array.from({ length: 60 }, (_, i) => `${i + 1} B B B B`).join(' ')}`

function setUp(over: Partial<PscImportDeps> = {}, imported: string[] = [], rejected: string[] = []) {
  const repo = {
    importedCodes: vi.fn(async () => imported),
    rejectedCodes: vi.fn(async () => rejected),
    recordRejected: vi.fn(),
    findExamByKey: vi.fn(async () => null),
    upsertExam: vi.fn(async (key: string, name: string) => ({ id: 'e1', key, name })),
    addPaper: vi.fn(async () => ({ id: 'p1' })),
    setPaperFile: vi.fn(),
    setKeyFile: vi.fn(),
    addQuestions: vi.fn(async () => 60),
    deletePaper: vi.fn(),
  }
  const deps: PscImportDeps = {
    repo: repo as unknown as ExamPaperRepository,
    site: {
      listRows: async (kind, page) => (page ? [] : kind === 'final' ? [row('Final Answer Key', [], ['/k.pdf'])] : [row('Provisional Answer Key', ['/q-A.pdf'], [])]),
      fetchPdf: async () => new Uint8Array([1]),
    },
    reader: { read: async () => read },
    storePdf: async (folder, name) => `${folder}/${name}`,
    pdfText: async () => keyText,
    ...over,
  }
  return { deps, repo }
}

describe('importing from Kerala PSC', () => {
  it('makes a draft with the key’s answers, the time limit and the credit', async () => {
    const { deps, repo } = setUp()
    const out = await importPscPapers(deps, 1, null)
    expect(out).toMatchObject({ imported: [{ id: 'p1', questions: 60, skipped: 0 }], failed: [], waiting: 0 })
    expect(repo.addPaper).toHaveBeenCalledWith(expect.objectContaining({ pscCode: '85/26', source: 'Kerala PSC', durationMinutes: 90, year: 2026 }))
    expect(repo.addPaper.mock.calls[0]).not.toContainEqual(expect.objectContaining({ published: true }))
    expect(repo.addQuestions).toHaveBeenCalledWith('p1', expect.arrayContaining([expect.objectContaining({ number: 1, correctIndex: 1 })]))
  })

  it('leaves alone a paper it already has', async () => {
    const { deps, repo } = setUp({}, ['85/26'])
    expect(await importPscPapers(deps, 1, null)).toEqual({ imported: [], failed: [], waiting: 0 })
    expect(repo.addPaper).not.toHaveBeenCalled()
  })

  it('does not try a paper it could not read again, unless staff ask', async () => {
    const { deps, repo } = setUp({}, [], ['85/26'])
    expect(await importPscPapers(deps, 1, null)).toEqual({ imported: [], failed: [], waiting: 0 })
    expect((await importPscPapers(deps, 1, null, { retryRejected: true })).imported).toHaveLength(1)
    expect(repo.addPaper).toHaveBeenCalledTimes(1)
  })

  it('keeps nothing when the reading falls short or saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const short = setUp({ reader: { read: async () => ({ ...read, questions: read.questions.slice(0, 20) }) } })
    expect((await importPscPapers(short.deps, 1, null)).failed[0].reason).toMatch(/only 20 questions/)
    expect(short.repo.addPaper).not.toHaveBeenCalled()
    expect(short.repo.recordRejected).toHaveBeenCalledWith('85/26', expect.stringMatching(/only 20/))
    const broken = setUp({
      storePdf: async () => {
        throw new Error('no storage')
      },
    })
    expect((await importPscPapers(broken.deps, 1, null)).failed).toHaveLength(1)
    expect(broken.repo.deletePaper).toHaveBeenCalledWith('p1')
    expect(broken.repo.recordRejected).not.toHaveBeenCalled()
  })
})
