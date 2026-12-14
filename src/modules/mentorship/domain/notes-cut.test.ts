import { describe, expect, it } from 'vitest'
import { hasQuestions, isQuestionsHeading, notesEnd, shownPages, shownPart, type PageText } from './notes-cut'

const page = (...lines: [string, number][]): PageText => ({ height: 800, lines: lines.map(([text, y]) => ({ text, y })) })
const notes = page(['A. Kerala Awards', 60], ['The highest literary honour', 200])

describe('isQuestionsHeading', () => {
  it('knows the headings used in the notes, in English and Malayalam', () => {
    for (const h of [
      'Practice Questions',
      'E. Practice questions',
      'Practice Questions (with key & explanation)',
      '6. Previous Year PSC Questions',
      'Answer Key',
      'പരിശീലന ചോദ്യങ്ങൾ',
      'എഫ്. മാതൃകാ ചോദ്യങ്ങൾ',
      'പരിശീലന \uFFFDചാദ്യങ്ങൾ',
      'E. പരിശീലന േചാദ��ൾ (ഉ�രവും വിശദീകരണവും)',
      'മാതൃകാ ചോദ്യങ്ങൾ (ഉത്തരവും വിശദീകരണവും)',
    ])
      expect(isQuestionsHeading(h), h).toBe(true)
  })

  it('leaves ordinary lines alone', () => {
    for (const l of ['പരിശീലനം; കശുവണ്ടി വ്യവസായം', 'േകരള മാതൃകാ വികസന പദ്ധതി', 'Questions about awards are asked every year', 'Students should practice questions from every topic daily.'])
      expect(isQuestionsHeading(l), l).toBe(false)
  })
})

describe('notesEnd', () => {
  it('drops the pages from a heading at the top of a page', () => {
    expect(notesEnd([notes, notes, page(['Practice Questions', 34]), page(['1. Which is it?', 60])])).toBe(2)
  })

  it('cuts part way down when notes share the page with the heading', () => {
    const shared = page(['Remember', 80], ['Formed in 1956', 120], ['Practice Questions', 406])
    expect(notesEnd([notes, shared])).toBe(1.5)
  })

  it('keeps the last points of the notes that sit above the heading near the top of a page', () => {
    const last = page(['8. Term-end dates to watch: Rajya Sabha Secretary General', 40], ['F. Practice questions', 80])
    expect(notesEnd([notes, last])).toBeCloseTo(1 + 74 / 800)
    expect(notesEnd([notes, page(['E.', 20], ['Practice questions', 22])])).toBe(1)
  })

  it('keeps every page when there are no questions, or nothing but questions', () => {
    expect(notesEnd([notes, notes])).toBe(2)
    expect(notesEnd([page(['Practice Questions', 30])])).toBe(1)
  })
})

describe('shownPages', () => {
  it('counts the part-page, and shows everything until the file has been looked at', () => {
    expect(shownPages({ pageCount: 9, notesEnd: 6 })).toBe(6)
    expect(shownPages({ pageCount: 5, notesEnd: 4.2 })).toBe(5)
    expect(shownPages({ pageCount: 5, notesEnd: null })).toBe(5)
    expect(hasQuestions({ pageCount: 5, notesEnd: 4.2 })).toBe(true)
    expect(hasQuestions({ pageCount: 5, notesEnd: 5 })).toBe(false)
  })
})

describe('shownPart', () => {
  const teacher = { appUserId: null, pageCount: 9, notesEnd: 4.25 }

  it('refuses pages after the notes and trims the page where they stop', () => {
    expect(shownPart(teacher, 3)).toBe(1)
    expect(shownPart(teacher, 4)).toBe(0.25)
    for (const n of [5, 8, -1, 1.5, Number.NaN]) expect(shownPart(teacher, n), String(n)).toBeNull()
  })

  it('never trims a student’s own file, and serves nothing of a teacher file not looked at yet', () => {
    expect(shownPart({ ...teacher, appUserId: 's1' }, 8)).toBe(1)
    expect(shownPart({ appUserId: null, pageCount: 3, notesEnd: null }, 0)).toBeNull()
  })
})
