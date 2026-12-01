import { describe, expect, it, vi } from 'vitest'
import type { ProgrammeRepository } from './ports'
import { deleteProgramme, removeStudent, updateProgramme } from './use-cases'

function fakeRepo() {
  const programme = { id: 'p1', title: 'LDC 2026 Mentorship', targetExam: null as string | null, description: null as string | null, published: true, createdAt: new Date(0) }
  const calls: string[] = []
  const repo = {
    findProgramme: async (id: string) => (id === 'p1' ? programme : null),
    updateProgramme: async (_id: string, d: { title: string; targetExam: string | null; description: string | null }) => {
      Object.assign(programme, d)
      calls.push('update')
      return programme
    },
    listProgrammeFileKeys: async () => ['k1', 'k2'],
    deleteProgramme: async () => void calls.push('delete'),
    endEnrolment: async (_p: string, e: string) => e === 'en1',
  }
  return { repo: repo as unknown as ProgrammeRepository, calls, programme }
}

describe('programme admin', () => {
  it('edits the name, target exam and description, and needs a name', async () => {
    const { repo, programme } = fakeRepo()
    await updateProgramme(repo, 'p1', { title: '  LDC 2027  ', targetExam: 'LDC', description: '' })
    expect(programme).toMatchObject({ title: 'LDC 2027', targetExam: 'LDC', description: null })
    await expect(updateProgramme(repo, 'p1', { title: '   ' })).rejects.toThrow(/name is required/)
    await expect(updateProgramme(repo, 'nope', { title: 'X' })).rejects.toThrow(/not found/)
  })

  it('deletes only when the exact name is typed, then removes the stored files', async () => {
    const { repo, calls } = fakeRepo()
    const remove = vi.fn(async () => {})
    await expect(deleteProgramme(repo, 'p1', 'wrong name', remove)).rejects.toThrow(/type the programme name/)
    await expect(deleteProgramme(repo, 'p1', undefined, remove)).rejects.toThrow(/type the programme name/)
    expect(calls).not.toContain('delete')

    const r = await deleteProgramme(repo, 'p1', '  ldc 2026 mentorship ', remove)
    expect(r).toEqual({ title: 'LDC 2026 Mentorship', filesRemoved: 2 })
    expect(calls).toContain('delete')
    expect(remove).toHaveBeenCalledTimes(2)
  })

  it('still deletes when a stored file cannot be removed', async () => {
    const { repo } = fakeRepo()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const flaky = vi.fn(async (key: string) => {
      if (key === 'k1') throw new Error('storage down')
    })
    expect(await deleteProgramme(repo, 'p1', 'LDC 2026 Mentorship', flaky)).toMatchObject({ filesRemoved: 1 })
  })

  it('removes a student, and says so when they are not on the programme', async () => {
    const { repo } = fakeRepo()
    await expect(removeStudent(repo, 'p1', 'en1')).resolves.toBeUndefined()
    await expect(removeStudent(repo, 'p1', 'nobody')).rejects.toThrow(/not found/)
  })
})
