import { describe, expect, it, vi } from 'vitest'
import type { ProgrammeRepository, StoredFile } from './ports'
import { importNotesQuestions, withNotesEnd } from './use-cases'

const file = (id: string, language: string, notesEnd: number | null = null, appUserId: string | null = null): StoredFile => ({
  id, dayId: 'd1', appUserId, filename: `${id}.pdf`, contentType: 'application/pdf', bytes: 1, pageCount: 5, language, notesEnd, createdAt: new Date(0), storageKey: id, programmeId: 'p1', dayNumber: 1,
})

const question = { text: 'Who gives it?', options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: null }

function fakeRepo(files: StoredFile[], banked = 0) {
  const repo = {
    findDay: async () => ({ id: 'd1', title: 'Awards' }),
    teacherFiles: async () => files,
    setNotesEnd: vi.fn(async () => {}),
    setQuestionsBanked: vi.fn(async () => {}),
    listDayQuestions: async () => [{ text: 'Already in the quiz' }],
    listBank: async () => Array.from({ length: banked }, (_, i) => ({ dayNumber: 1, text: `q${i}` })),
    addBankQuestions: vi.fn(async (_p: string, _d: number, q: unknown[]) => q.length),
  }
  return { repo: repo as unknown as ProgrammeRepository, spies: repo }
}

describe('withNotesEnd', () => {
  it('looks in a teacher file once and remembers, and leaves a student’s file alone', async () => {
    const { repo, spies } = fakeRepo([])
    const scan = vi.fn(async () => 3)
    expect((await withNotesEnd(repo, file('a', 'en'), scan)).notesEnd).toBe(3)
    expect(spies.setNotesEnd).toHaveBeenCalledWith('a', 3)
    await withNotesEnd(repo, file('b', 'en', 3), scan)
    await withNotesEnd(repo, file('c', 'en', null, 's1'), scan)
    expect(scan).toHaveBeenCalledTimes(1)
  })
})

describe('importNotesQuestions', () => {
  const read = () => vi.fn<(f: StoredFile, t: { existing: { text: string }[] }) => Promise<{ questions: (typeof question)[] }>>(async () => ({ questions: [question] }))

  it('reads one set, English when it has questions, only files that have them', async () => {
    const { repo, spies } = fakeRepo([file('en-q', 'en', 3), file('en-plain', 'en', 5), file('ml-q', 'ml', 3)])
    const reader = read()
    expect(await importNotesQuestions(repo, async () => null, 'p1', 1, reader)).toEqual({ added: 1, leftOut: [] })
    expect(reader.mock.calls.map(([f]) => f.id)).toEqual(['en-q'])
    // What the AI quiz asks does not keep a printed question out of the bank.
    expect(reader.mock.calls[0][1].existing.map((q) => q.text)).not.toContain('Already in the quiz')
    expect(spies.setQuestionsBanked).toHaveBeenCalledWith(['en-q', 'en-plain', 'ml-q'])
  })

  it('reads Malayalam when it is the only set, and never a set whose other language was collected', async () => {
    const malayalam = read()
    await importNotesQuestions(fakeRepo([file('ml-q', 'ml', 3)]).repo, async () => null, 'p1', 1, malayalam)
    expect(malayalam.mock.calls.map(([f]) => f.id)).toEqual(['ml-q'])
    const again = read()
    const done = { ...file('ml-q', 'ml', 3), questionsBankedAt: new Date(0) }
    await importNotesQuestions(fakeRepo([done, file('en-q', 'en', 3)]).repo, async () => null, 'p1', 1, again)
    expect(again).not.toHaveBeenCalled()
  })

  it('adds nothing when the topic’s bank is full', async () => {
    const { repo } = fakeRepo([file('en-q', 'en', 3)], 300)
    const reader = read()
    expect(await importNotesQuestions(repo, async () => null, 'p1', 1, reader)).toEqual({ added: 0, leftOut: [] })
    expect(reader).not.toHaveBeenCalled()
  })
})
