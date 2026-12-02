import { describe, expect, it, vi } from 'vitest'
import { syncExamProgramme, type ProgrammeDeps } from './exam-programme'
import type { PdfLine } from '../domain/exam-programme'

const L = (x: number, y: number, text: string, w = 40): PdfLine => ({ page: 0, x, y, w, text })
const table: PdfLine[] = [L(27, 300, '1', 4), L(47, 300, '020/2026', 31), L(90, 295, 'JUNIOR ASSISTANT', 100), L(416, 295, '05/12/2026'), L(415, 304, 'SATURDAY'), L(343, 300, 'STATEWIDE'), L(724, 300, '15404', 21)]
const listing = '<a href="/sites/default/files/2026-10/dec.pdf">EXAMINATION PROGRAMME FOR THE MONTH OF DECEMBER 2026 (FINALIZED AFTER DATE OF CONFIRMATION)</a>'

function deps(over: Partial<ProgrammeDeps['reader']> = {}, claim = true) {
  const d = {
    gather: { claimSource: vi.fn(async () => claim), finishSource: vi.fn(async () => {}) },
    updates: { replaceSourcedExamDates: vi.fn(async () => {}) },
    reader: { listing: vi.fn(async () => [listing]), lines: vi.fn(async () => table), ...over },
  }
  return d
}

describe('syncExamProgramme', () => {
  it('replaces this month’s imported dates (from today) with the programme’s exam days', async () => {
    const d = deps()
    expect(await syncExamProgramme(d, '2026-12-02', new Date())).toEqual({ days: 1, error: null })
    expect(d.updates.replaceSourcedExamDates).toHaveBeenCalledWith('Kerala PSC', '2026-12-02', '2026-12-31', [
      { title: 'Junior Assistant', place: 'Statewide', examOn: '2026-12-05', note: 'Source: Kerala PSC examination programme.' },
    ])
    expect(d.gather.finishSource).toHaveBeenCalledWith('kerala-psc-exam-programme', { found: 1, error: null })
  })

  it('does nothing when checked recently', async () => {
    const d = deps({}, false)
    expect(await syncExamProgramme(d, '2026-12-02', new Date())).toBeNull()
    expect(d.reader.listing).not.toHaveBeenCalled()
  })

  it('keeps what it had when a PDF reads as empty or fails, and says so', async () => {
    const d = deps({ lines: vi.fn(async () => []) })
    expect(await syncExamProgramme(d, '2026-12-02', new Date())).toEqual({ days: 0, error: 'Could not read the 2026-12 programme' })
    expect(d.updates.replaceSourcedExamDates).not.toHaveBeenCalled()
  })

  it('a site outage is recorded, never thrown', async () => {
    const d = deps({ listing: vi.fn(async () => Promise.reject(new Error('down'))) })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await syncExamProgramme(d, '2026-12-02', new Date()))?.error).toMatch(/Could not reach/)
  })
})
