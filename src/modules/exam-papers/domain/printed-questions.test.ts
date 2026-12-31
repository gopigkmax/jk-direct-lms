import { describe, expect, it } from 'vitest'
import { askAroundRefusals } from '@/modules/ai/domain/pieces'
import { keyLines, numberedOn, printedKey, printedQuestions, textPieces } from './printed-questions'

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

  it('keeps choices that look alike once their numbers are taken out, though they sit where a header would', () => {
    const numbers = (n: number, first: number) => `${n}. How many?\nA) ${first}\nB) ${first + 1}\nC) ${first + 2}\nD) ${first + 3}`
    const all = [numbers(1, 10), numbers(2, 20), numbers(3, 30)]
    expect(printedQuestions(all, 2).questions[0]).toMatchObject({ number: 2, options: ['20', '21', '22', '23'] })
  })

  it('does not run a question with a lost choice into the next one', () => {
    const out = printedQuestions(['1. One?\nA) a\nB) b\n2. Two?\nA) a\nB) b\nC) c\nD) d'], 1)
    expect(out.questions.map((q) => q.text)).toEqual(['Two?'])
    expect(out.complete).toBe(false)
  })

  it('finishes a question that runs over onto the next page, once', () => {
    const all = ['1. One?\nA) a\nB) b\nC) c\nD) d\n2. Two\nA) e', 'B) f\nC) g\nD) h\n3. Three?\nA) i\nB) j\nC) k\nD) l']
    expect(printedQuestions(all, 1)).toMatchObject({ questions: [{ number: 1 }, { number: 2, options: ['e', 'f', 'g', 'h'] }], complete: true })
    expect(printedQuestions(all, 2)).toMatchObject({ questions: [{ number: 3 }], complete: true })
  })

  it('reads choices written "A." beside an answer key on the same page', () => {
    const page2 = '9. You are coming, ____?\nA. is not it\nB. do you\nC. are not you\nD. are you\n10. Good ___ maths.\nA. in\nB. at\nC. on\nD. with\nAnswer key\n1-B   2-C   3-A   9-C   10-B'
    const out = printedQuestions([page2], 1)
    expect(out.complete).toBe(true)
    expect(out.questions.map((q) => [q.number, q.options.length, q.correct_index])).toEqual([[9, 4, 2], [10, 4, 1]])
    expect([...keyLines(page2.split('\n'))]).toEqual([11])
  })

  it('knows which page each number is printed on, whatever lists the questions hold', () => {
    const at = numberedOn(['1. First\nA) x\n2. Match\n1. one\n2. two\n3. three', 'Q4) Fourth\n5. Fifth', '6. Sixth'])
    expect([...at]).toEqual([[1, 1], [2, 1], [3, 1], [4, 2], [5, 2], [6, 3]])
  })

  it('cuts a long document only where a question starts', () => {
    const text = Array.from({ length: 60 }, (_, i) => `${i + 1}. ${'word '.repeat(40)}\nA) a\nB) b\nC) c\nD) d`).join('\n')
    const pieces = textPieces(text)
    expect(pieces.length).toBeGreaterThan(1)
    expect(pieces.join('\n')).toBe(text)
    expect(pieces.every((p) => /^\d+\. /.test(p))).toBe(true)
  })

  it('reads answers only from a table of answers', () => {
    expect(printedKey(pages).get(12)).toBe(2)
    expect(printedKey(['1. A']).size).toBe(0)
  })

  it('writes the key out for the AI, but not one where a number has two answers', () => {
    const five = [[1, 0], [2, 1], [3, 2], [4, 3], [5, 0]]
    expect([...printedKey(['1. A\n2. B\n3. C\n4. D\n5. A'])]).toEqual(five)
    expect([...printedKey(['ANSWERS\n1-A 2-B 3-C\n4-D, 5-A'])]).toEqual(five)
    expect([...printedKey(['1\nA\n2\nB\n3\nC\n4\nD\n5\nA'])]).toEqual(five)
    // Two sections that each start at 1: the numbers do not say which question is meant.
    expect(printedKey(['1. A\n2. B\n3. C\n1. D\n2. B\n3. C']).size).toBe(0)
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
