import { describe, expect, it } from 'vitest'
import { cleanPost, examDays, parseProgramme, pickProgrammes, programmeLinks, type PdfLine } from './exam-programme'

const L = (page: number, x: number, y: number, text: string, w = text.length * 4): PdfLine => ({ page, x, y, w, text })

// Laid out like a real programme page: header, then rows anchored by serial + category number.
const header = [L(0, 135, 281, 'Name of Post', 47), L(0, 263, 281, 'Department', 43), L(0, 345, 285, 'District wise'), L(0, 349, 276, 'Statewide/ '), L(0, 716, 285, 'candidates', 38)]
const row = (y: number, sl: string, cat: string, post: string[], date: string | null, place: string, cand: string, extra: PdfLine[] = []) => [
  L(0, 27, y, sl, 4),
  L(0, 47, y, cat, 31),
  ...post.map((p, i) => L(0, 90, y - 10 + i * 9, p, 120)),
  L(0, 343, y, place, 47),
  L(0, 724, y, cand, 21),
  ...(date ? [L(0, 416, y - 5, date, 38), L(0, 415, y + 4, 'TUESDAY', 39)] : []),
  L(0, 477, y, '28/12/2026', 38), // admission tickets: a date with no weekday — never the exam date
  ...extra,
]

describe('parseProgramme', () => {
  it('reads each row: post, place, candidates and the exam date (not the admission-ticket date)', () => {
    const lines = [
      ...header,
      ...row(330, '1', '698/2025', ['ASSISTANT DIRECTOR OF NATIONAL', 'SAVINGS', '- DIRECT RECRUITMENT', 'Main Examination'], '12/01/2027', 'STATEWIDE', '33122'),
      ...row(420, '2', '090/2026', ['JUNIOR CLERK- GENERAL', 'CATEGORY'], '27/01/2027', 'THRISSUR', '31,988'),
    ]
    expect(parseProgramme(lines)).toEqual([
      { catNo: '698/2025', post: 'Assistant Director of National Savings', place: 'Statewide', examOn: '2027-01-12', candidates: 33122 },
      { catNo: '090/2026', post: 'Junior Clerk- General Category', place: 'Thrissur', examOn: '2027-01-27', candidates: 31988 },
    ])
  })

  it('leaves out postponed rows, and a row sharing a merged date cell takes the nearest date', () => {
    const lines = [
      ...header,
      ...row(300, '1', '047/2026', ['STATION OFFICER(TRAINEE)'], '20/01/2027', 'STATEWIDE', '7518'),
      ...row(360, '2', '078/2026', ['JUNIOR INSTRUCTOR'], null, 'STATEWIDE', '40', [L(0, 579, 360, 'POSTPONED')]),
      ...row(420, '3', '044/2026', ['ASSISTANT ENGINEER'], null, 'STATEWIDE', '7847'),
    ]
    const got = parseProgramme(lines)
    expect(got.map((e) => [e.catNo, e.examOn])).toEqual([
      ['047/2026', '2027-01-20'],
      ['044/2026', '2027-01-20'],
    ])
  })

  it('reads nothing from a page with no table rather than guessing', () => {
    expect(parseProgramme([L(0, 100, 100, 'EXAMINATION PROGRAMME FOR THE MONTH OF JANUARY 2027')])).toEqual([])
  })
})

describe('cleanPost', () => {
  it('keeps the post and drops the recruitment detail', () => {
    expect(cleanPost('ASSISTANT DIRECTOR OF NATIONAL SAVINGS (BY TRANSFER FROM AMONG THE GENERAL EXTENSION OFFICERS (HOUSING/ IRD) IN THE RURAL DEVELOPMENT DEPARTMENT) Main Examination')).toBe(
      'Assistant Director of National Savings',
    )
    expect(cleanPost('TYPIST GR.II')).toBe('Typist GR.II')
    expect(cleanPost('SUPERVISOR (PERSONNEL & ADMINISTRATION')).toBe('Supervisor (Personnel & Administration)')
    expect(cleanPost('Name of Post JUNIOR ASSISTANT')).toBe('Junior Assistant')
  })
})

describe('examDays', () => {
  const e = (examOn: string, post: string, candidates: number | null) => ({ catNo: '1/2026', post, place: 'Statewide', examOn, candidates })

  it('one entry per day from today, titled by the biggest exam, the rest in the note', () => {
    const days = examDays([e('2026-12-01', 'Old', 9), e('2026-12-05', 'Supervisor', 27640), e('2026-12-05', 'Junior Assistant', 62918), e('2026-12-05', 'Junior Assistant', 10)], '2026-12-02')
    expect(days).toEqual([{ title: 'Junior Assistant', place: 'Statewide', examOn: '2026-12-05', note: 'Also that day: Supervisor. Source: Kerala PSC examination programme.' }])
  })
})

describe('programme links', () => {
  const html = `
    <a href="http://www.keralapsc.gov.in/sites/default/files/2026-11/a.pdf" target="_blank">EXAMINATION PROGRAMME FOR THE MONTH OF JANUARY 2027 (FINALIZED AFTER DATE OF CONFIRMATION)</a>
    <a href="http://www.keralapsc.gov.in/sites/default/files/2026-11/b.pdf">EXAMINATION PROGRAMME FOR THE MONTH OF FEBRUARY 2027 (FOR SUBMITTING CONFIRMATION)</a>
    <a href="/sites/default/files/2026-10/c.pdf">EXAMINATION PROGRAMME FOR THE MONTH OF DECEMBER 2026 (FINALIZED AFTER DATE OF CONFIRMTAION)</a>
    <a href="/sites/default/files/2026-11/d.pdf">MODIFIED EXAMINATION PROGRAMME FOR THE MONTH OF DECEMBER 2026 FINALISED AFTER DATE OF CONFIRMATION</a>
    <a href="/sites/default/files/2026-09/e.pdf">EXAMINATION PROGRAMME FOR THE MONTH OF NOVEMBER 2026 (FINALIZED AFTER DATE OF CONFIRMATION)</a>
    <a href="https://example.com/x.pdf">EXAMINATION PROGRAMME FOR THE MONTH OF MARCH 2027 (FINALIZED)</a>`

  it('finalised programmes only, on the PSC site, one per month from this month — modified wins', () => {
    expect(pickProgrammes(programmeLinks(html), '2026-12')).toEqual([
      { url: 'https://www.keralapsc.gov.in/sites/default/files/2026-11/d.pdf', month: '2026-12', modified: true },
      { url: 'https://www.keralapsc.gov.in/sites/default/files/2026-11/a.pdf', month: '2027-01', modified: false },
    ])
  })
})
