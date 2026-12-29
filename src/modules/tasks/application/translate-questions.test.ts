import { describe, expect, it } from 'vitest'
import type { Translated } from '@/modules/mentorship/domain/translation'
import { bothWordings, mlOf, needsMalayalam, translateExamQuestions, type ExamTranslationRepository, type ExamTranslator, type WaitingQuestion } from './translate-questions'
import { askedView, resultOf } from './use-cases'

const q = (id: string, over: Partial<WaitingQuestion> = {}): WaitingQuestion => ({ exam: 'weekly', id, text: `Q ${id}`, options: ['a', 'b'], explanation: null, mlNote: null, ...over })
const both = { text: 'Capital?', options: ['Kochi', 'Delhi'], textMl: 'തലസ്ഥാനം?', optionsMl: ['കൊച്ചി', 'ഡൽഹി'], explanationMl: 'വിശദീകരണം' }

function fake(waiting: WaitingQuestion[]) {
  const saved = new Map<string, { textMl: string | null; mlNote: string | null }>()
  const asked: unknown[] = []
  const repo: ExamTranslationRepository = {
    async listWaiting(today, subjects) {
      asked.push([today, subjects])
      return waiting.filter((w) => !saved.get(w.id)?.textMl).map((w) => ({ ...w, mlNote: saved.get(w.id)?.mlNote ?? w.mlNote }))
    },
    async save(sent, data) {
      saved.set(sent.id, data)
    },
  }
  return { repo, saved, asked }
}
const done = (x: { text: string; options: string[]; explanation: string | null }): Translated => ({ ...x, ml: { text: `മ ${x.text}`, options: x.options.map((o) => `മ${o}`), explanation: null }, note: null })
const ai: ExamTranslator = { translate: async (list) => list.map(done) }

describe('the second language of an exam', () => {
  it('asks only for current affairs among the monthly exams: never vocabulary or maths', async () => {
    const { repo, asked } = fake([])
    await translateExamQuestions(repo, ai, null, '2026-12-29')
    expect(asked).toEqual([['2026-12-29', ['current_affairs']]])
  })

  it('translates a full exam in a few rounds', async () => {
    const { repo, saved } = fake(Array.from({ length: 50 }, (_, i) => q(`${i}`)))
    expect(await translateExamQuestions(repo, ai, null, 'd')).toEqual({ translated: 24, remaining: 26 })
    await translateExamQuestions(repo, ai, null, 'd')
    expect(await translateExamQuestions(repo, ai, null, 'd')).toEqual({ translated: 2, remaining: 0 })
    expect(saved.size).toBe(50)
  })

  it('keeps what worked when one batch fails, and says so when all do', async () => {
    const { repo, saved } = fake(Array.from({ length: 16 }, (_, i) => q(`${i}`)))
    const half: ExamTranslator = { translate: async (list) => (list[0].text === 'Q 0' ? Promise.reject(new Error('down')) : list.map(done)) }
    expect(await translateExamQuestions(repo, half, null, 'd')).toEqual({ translated: 8, remaining: 8 })
    expect(saved.has('0')).toBe(false)
    await expect(translateExamQuestions(fake([q('0')]).repo, half, null, 'd')).rejects.toThrow('down')
  })

  it('leaves a question the safety filter refused alone, and tries other failures again', () => {
    expect(needsMalayalam({ ...q('1'), mlNote: 'not translated: the AI safety filter blocked this wording' })).toBe(false)
    expect(needsMalayalam({ ...q('1'), mlNote: 'not translated: try again' })).toBe(true)
    expect(needsMalayalam(both)).toBe(false)
  })

  it('shows Malayalam only when whole, hides its explanation during the exam, and gives it with the marks', () => {
    expect(mlOf({ ...both, optionsMl: ['കൊച്ചി'] })).toBeUndefined()
    expect(askedView({ id: '1', ...both }).ml).toEqual({ text: both.textMl, options: both.optionsMl, explanation: null })
    expect(askedView(q('1'))).toEqual({ id: '1', text: 'Q 1', options: ['a', 'b'] })
    expect(resultOf([{ ...both, correctIndex: 1, explanation: 'x' }], { answers: [1] }).review[0].ml?.explanation).toBe(both.explanationMl)
  })

  it('knows a question in either language, so the same paper is not added twice', () => {
    expect(bothWordings([both, q('1')])).toEqual([{ text: both.text, options: both.options }, { text: both.textMl, options: both.optionsMl }, { text: 'Q 1', options: ['a', 'b'] }])
  })
})
