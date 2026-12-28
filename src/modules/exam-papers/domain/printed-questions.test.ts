import { describe, expect, it } from 'vitest'
import { askAroundRefusals } from '@/modules/ai/domain/pieces'
import { printedKey, printedKeyNote, printedQuestions } from './printed-questions'

const page = (body: string, n: number) => `JK Direct - Law\n\n${body}\n\nJK Direct | Coaching\nPage ${n} / 3\n`
const pages = [
  page('10. Under the Act the information shall be\nprovided within\nA) one day\nB) two days\nC) three\ndays\nD) four days\n11. Match the following:\na. First\nb. Second\nc. Third\nd. Fourth\ni. one\nii. two\niii. three\niv. four\na\nb\nc\nd\nA)\ni\nii\niii\niv\nB)\nii\ni\niii\niv\nC)\ni\niii\nii\niv\nD)\nii\niv\ni\niii', 1),
  page('12. A question cut off at the foot\nA) yes\nB) no', 2),
  page('ANSWER KEY\n10. B\n11. A\n12. C\n13. D\n14. A', 3),
]

describe('copying questions from a PDF’s own text', () => {
  it('copies each question with its choices and the answer from the key, leaving headers out', () => {
    const out = printedQuestions(pages, 1)
    expect(out.complete).toBe(true)
    expect(out.questions[0]).toMatchObject({ number: 10, text: 'Under the Act the information shall be provided within', options: ['one day', 'two days', 'three days', 'four days'], correct_index: 1 })
    expect(out.questions[1].options[0]).toBe('a-i, b-ii, c-iii, d-iv')
    expect(out.questions[1].text).toContain('\ni. one')
  })

  it('says a page is not complete when a question on it is cut', () => {
    expect(printedQuestions(pages, 2)).toMatchObject({ questions: [], complete: false })
  })

  it('does not report the answer page or a scanned page wrongly', () => {
    expect(printedQuestions(pages, 3)).toEqual({ questions: [], complete: true })
    expect(printedQuestions([''], 1).complete).toBe(false)
  })

  it('reads answers only from a table of answers', () => {
    expect(printedKey(pages).get(12)).toBe(2)
    expect(printedKey(['1. A']).size).toBe(0)
  })

  it('writes the key out for the AI, but not one where a number has two answers', () => {
    expect(printedKeyNote(pages)).toContain('10-B 11-A 12-C 13-D 14-A')
    expect(printedKeyNote(['no key here'])).toBe('')
    expect(printedKeyNote(['1. A\n2. B\n3. C\n1. D\n2. B\n3. C'])).toBe('')
  })

  it('never saves what an old Malayalam font copies out as', () => {
    expect(printedQuestions(['1. tIcf¯nse Gähpw\nA) a\nB) b\nC) c\nD) d'], 1).questions).toEqual([])
  })

  it('never saves Malayalam copied from a text layer', () => {
    expect(printedQuestions(['1. ചോദ്യം\nA) a\nB) b\nC) c\nD) d'], 1).questions).toEqual([])
  })
})

describe('askAroundRefusals', () => {
  it('gives up only on the refused item and keeps the order and places of the rest', async () => {
    const ask = async (items: string[], offset: number) => {
      if (items.includes('bad')) throw new Error('refused')
      return items.map((x, i) => `${x}@${offset + i}`)
    }
    expect(await askAroundRefusals(['a', 'b', 'bad', 'c', 'd'], ask, () => true, () => ['-'])).toEqual(['a@0', 'b@1', '-', 'c@3', 'd@4'])
  })
})
