import { describe, expect, it } from 'vitest'
import { addQuestion, deleteTopic, removeFile, translateQuestions, getBanner, importPapers, saveReadTopics, resetAttempt, mergeRepeats, reorderFiles, getTopicExam, getPracticeExam, tickTopicExam, startTopicExam, submitTopicExam } from './advanced-topics'
import type { AdvancedAttemptRow, AdvancedTopicsRepository, AdvancedQuestionRow, AdvancedStartRow, AdvancedTopicRow } from './ports'
import { tickIncrement } from '@/modules/mentorship/domain/gamification'
import { AdvancedTopicsConflictError, durationLabel, summarizeResults, type AdvancedSettings } from '../domain/advanced-topics'

function fake(course: Partial<AdvancedSettings> = {}) {
  const state = {
    course: { enabled: true, subtitle: null, ...course } as AdvancedSettings,
    questions: [] as AdvancedQuestionRow[],
    starts: new Map<string, AdvancedStartRow>(),
    attempts: [] as (AdvancedAttemptRow & { appUserId: string })[],
    limit: null as number | null,
    removed: [] as string[],
  }
  const extra: AdvancedTopicRow[] = []
  const topic = (): AdvancedTopicRow => ({ id: 't1', title: 'Law', durationMinutes: 20, position: 0, questionLimit: state.limit, questions: state.questions.length, starts: state.starts.size, attempts: state.attempts.length })
  const repo: AdvancedTopicsRepository = {
    getCourse: async () => state.course,
    saveSettings: async () => {},
    listTopics: async () => [topic(), ...extra],
    findTopic: async (id) => (id === 't1' ? topic() : null),
    createTopic: async (d) => {
      extra.push({ id: `n${extra.length}`, title: d.title, durationMinutes: d.durationMinutes, position: 1, questionLimit: d.questionLimit ?? null, questions: 0, starts: 0, attempts: 0 })
      return extra[extra.length - 1]
    },
    updateTopic: async () => {},
    deleteTopic: async (id) => void state.removed.push(id),
    listResults: async () => [],
    resetAttempt: async (_t, u) => {
      const had = state.starts.delete(u)
      state.attempts = state.attempts.filter((a) => a.appUserId !== u)
      return had
    },
    saveTranslation: async (sent, d) => {
      const q = state.questions.find((x) => x.id === sent.id && x.text === sent.text && x.options.join() === sent.options.join())
      if (q) Object.assign(q, d)
    },
    updateQuestion: async () => true,
    listQuestions: async () => state.questions,
    reorderTopics: async () => {},
    reorderQuestions: async (_t, ids) => void (state.questions = ids.flatMap((id) => state.questions.filter((q) => q.id === id))),
    addQuestion: async (topicId, d) => {
      const row = { id: `q${state.questions.length}`, topicId, position: state.questions.length, ...d, sourceFile: d.sourceFile ?? null, checkAnswer: d.checkAnswer ?? false, textMl: null as string | null, optionsMl: [] as string[], explanationMl: null as string | null, mlNote: null as string | null }
      state.questions.push(row)
      return row
    },
    deleteQuestion: async (_t, id) => {
      state.questions = state.questions.filter((q) => q.id !== id)
      return true
    },
    startTopic: async (_t, u) => {
      if (!state.starts.has(u)) state.starts.set(u, { activeSeconds: 0, lastTickAt: null })
      return new Date('2026-12-17T10:00:00Z')
    },
    addActiveSeconds: async (_t, u, seconds, now) => {
      const s = state.starts.get(u)!
      s.activeSeconds += tickIncrement(seconds, s.lastTickAt ? now.getTime() - s.lastTickAt.getTime() : null)
      s.lastTickAt = now
      return s.activeSeconds
    },
    findStart: async (_t, u) => state.starts.get(u) ?? null,
    findAttempt: async (_t, u) => state.attempts.find((a) => a.appUserId === u) ?? null,
    listAttempts: async (u) => state.attempts.filter((a) => a.appUserId === u),
    saveAttempt: async (d) => {
      if (state.attempts.some((a) => a.appUserId === d.appUserId)) throw new AdvancedTopicsConflictError('already')
      state.attempts.push({ ...d })
    },
  }
  return { repo, state }
}

const Q = { text: 'Capital of Kerala?', options: ['Kochi', 'Thiruvananthapuram'], correctIndex: 1 }
const T0 = new Date('2026-12-17T10:00:00Z')

describe('banner', () => {
  it('shows while on, with no end date', async () => {
    const { repo } = fake()
    expect(await getBanner(repo)).toEqual({ subtitle: null })
  })
  it('is hidden while off', async () => {
    const { repo } = fake({ enabled: false })
    expect(await getBanner(repo)).toBeNull()
  })
})

describe('importPapers', () => {
  const rq = (text: string) => ({ text, options: ['a', 'b'], correctIndex: 0, explanation: null })
  it('makes a topic for each name in the file and adds to one that exists', async () => {
    const { repo, state } = fake()
    const out = await importPapers(repo, 'f.pdf', async () => ({ topics: [{ title: 'Banking', questions: [rq('one'), rq('two')] }, { title: 'Law', questions: [rq('three')] }], skipped: 0 }))
    expect(out.topics).toEqual([{ title: 'Banking', added: 2, created: true }, { title: 'Law', added: 1, created: false }])
    expect(state.questions.map((x) => x.text)).toEqual(['one', 'two', 'three'])
  })
  it('saves what the director checked, under the name given, and refuses a topic students have started', async () => {
    const { repo, state } = fake()
    const four = (text: string, checkAnswer = false) => ({ text, options: ['a', 'b', 'c', 'd'], correctIndex: 2, explanation: null, checkAnswer })
    const out = await saveReadTopics(repo, 'f.pdf', [{ title: ' Banking  Law ', questions: [four('one', true), four('two')] }], {})
    expect(out.topics).toEqual([{ title: 'Banking Law', added: 2, created: true }])
    expect(state.questions.map((x) => x.checkAnswer)).toEqual([true, false])
    await expect(saveReadTopics(repo, 'f.pdf', [{ title: '', questions: [four('x')] }], {})).rejects.toThrow(/name/)
    await addQuestion(repo, 't1', Q)
    await startTopicExam(repo, 't1', 'u1')
    await expect(saveReadTopics(repo, 'f.pdf', [{ title: 'law', questions: [four('x')] }], {})).rejects.toBeInstanceOf(AdvancedTopicsConflictError)
  })
  it('skips repeats and topics students have started', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', Q)
    const out = await importPapers(repo, 'f.pdf', async () => ({ topics: [{ title: 'Law', questions: [{ ...rq(Q.text), options: Q.options }, rq('new')] }], skipped: 0 }))
    expect(out.topics[0]).toMatchObject({ added: 1 })
    expect(out.skipped).toBe(1)
    await startTopicExam(repo, 't1', 'u1')
    const locked = await importPapers(repo, 'f.pdf', async () => ({ topics: [{ title: 'Law', questions: [rq('later')] }], skipped: 0 }))
    expect(locked.topics).toEqual([])
    expect(state.questions.map((x) => x.text)).not.toContain('later')
  })
})

describe('topic exam', () => {
  it('runs start → submit, once, with PSC marking', async () => {
    const { repo } = fake()
    await addQuestion(repo, 't1', Q)
    await addQuestion(repo, 't1', { ...Q, text: 'Capital of India?', options: ['Delhi', 'Mumbai'], correctIndex: 0 })
    expect((await getTopicExam(repo, 't1', 'u1')).state).toBe('ready')
    await startTopicExam(repo, 't1', 'u1')
    const running = await getTopicExam(repo, 't1', 'u1')
    expect(running.state).toBe('running')
    // five minutes on the exam screen
    for (let t = 0; t <= 300; t += 15) await tickTopicExam(repo, 't1', 'u1', t ? 15 : 0, new Date(T0.getTime() + t * 1000))
    // one right, one wrong: 1 − 1/3
    const result = await submitTopicExam(repo, 't1', 'u1', [1, 1], new Date('2026-12-17T10:05:00Z'))
    expect(result).toMatchObject({ score: 0.67, correct: 1, wrong: 1, secondsTaken: 300 })
    await expect(submitTopicExam(repo, 't1', 'u1', [1, 0], new Date('2026-12-17T10:06:00Z'))).rejects.toBeInstanceOf(AdvancedTopicsConflictError)
    expect((await getTopicExam(repo, 't1', 'u1')).state).toBe('done')
  })
  it('refuses to start when the course is hidden, and locks questions once someone has started', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', Q)
    await startTopicExam(repo, 't1', 'u1')
    await expect(addQuestion(repo, 't1', Q)).rejects.toThrow(/locked/)
    state.course = { ...state.course, enabled: false }
    expect((await getTopicExam(repo, 't1', 'u2')).state).toBe('closed')
    await expect(startTopicExam(repo, 't1', 'u2')).rejects.toThrow(/not open/)
  })
  it('does not record a score once the questions are cleared', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', Q)
    await startTopicExam(repo, 't1', 'u1')
    state.questions = []
    await expect(submitTopicExam(repo, 't1', 'u1', [1], T0)).rejects.toThrow(/closed/)
  })
  it('keeps the score when no questions are left, without a review', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', Q)
    await startTopicExam(repo, 't1', 'u1')
    await submitTopicExam(repo, 't1', 'u1', [1], T0)
    state.questions = []
    const view = await getTopicExam(repo, 't1', 'u1')
    expect(view).toMatchObject({ state: 'done', result: { score: 1, total: 1, review: [] } })
  })
})

describe('the exam clock', () => {
  const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000)
  const sitting = async () => {
    const f = fake()
    await addQuestion(f.repo, 't1', Q)
    await startTopicExam(f.repo, 't1', 'u1')
    return f
  }
  it('runs only while the exam screen is open', async () => {
    const { repo } = await sitting()
    await tickTopicExam(repo, 't1', 'u1', 0, T0)
    expect(await tickTopicExam(repo, 't1', 'u1', 15, at(15))).toEqual({ secondsLeft: 20 * 60 - 15 })
    // away for an hour: opening it again costs nothing
    expect(await tickTopicExam(repo, 't1', 'u1', 0, at(3600))).toEqual({ secondsLeft: 20 * 60 - 15 })
    expect(await getTopicExam(repo, 't1', 'u1')).toMatchObject({ state: 'running', secondsLeft: 20 * 60 - 15 })
    // long after the start, the answers still count
    expect(await submitTopicExam(repo, 't1', 'u1', [1], at(3605))).toMatchObject({ correct: 1, secondsTaken: 20 })
  })
  it('counts nothing once handed in', async () => {
    const { repo, state } = await sitting()
    await submitTopicExam(repo, 't1', 'u1', [1], T0)
    expect(await tickTopicExam(repo, 't1', 'u1', 15, at(30))).toEqual({ secondsLeft: 0 })
    expect(state.starts.get('u1')!.activeSeconds).toBe(0)
  })
  it('offers practice only after the first hand-in, without the answers', async () => {
    const { repo } = await sitting()
    expect(await getPracticeExam(repo, 't1', 'u1')).toBeNull()
    await submitTopicExam(repo, 't1', 'u1', [1], T0)
    const practice = await getPracticeExam(repo, 't1', 'u1')
    expect(practice!.questions[0]).not.toHaveProperty('correctIndex')
    expect(await getTopicExam(repo, 't1', 'u1')).toMatchObject({ state: 'done', reattempt: true })
  })
})

describe('managing topics', () => {
  it('asks only the first questions when a topic has a limit, and marks those', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', Q)
    await addQuestion(repo, 't1', { ...Q, text: 'Second?' })
    state.limit = 1
    await startTopicExam(repo, 't1', 'u1')
    const running = await getTopicExam(repo, 't1', 'u1')
    expect(running.state === 'running' && running.questions).toHaveLength(1)
    expect(await submitTopicExam(repo, 't1', 'u1', [1, 1], T0)).toMatchObject({ total: 1, score: 1 })
  })
  it('removes a topic even after someone has started it', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', Q)
    await startTopicExam(repo, 't1', 'u1')
    await deleteTopic(repo, 't1')
    expect(state.removed).toEqual(['t1'])
  })
  it('takes back a file, and refuses to cut into a started topic', async () => {
    const { repo, state } = fake()
    await importPapers(repo, 'f.pdf', async () => ({ topics: [{ title: 'Law', questions: [{ text: 'one', options: ['a', 'b'], correctIndex: 0, explanation: null }] }], skipped: 0 }))
    expect(await removeFile(repo, 'f.pdf')).toEqual({ questions: 1, topics: 1 })
    await addQuestion(repo, 't1', Q)
    await startTopicExam(repo, 't1', 'u1')
    await expect(removeFile(repo, 'f.pdf')).rejects.toBeInstanceOf(AdvancedTopicsConflictError)
    expect(state.removed).toEqual(['t1'])
  })
})

describe('results', () => {
  const row = (appUserId: string, topicId: string, correct: number, wrong: number, seconds: number) => ({ appUserId, name: appUserId, topicId, topic: topicId, score: correct, total: 10, correct, wrong, seconds, at: new Date(seconds) })
  it('gives one line per student with their topics, marks, accuracy and time', () => {
    const out = summarizeResults([row('a', 't1', 5, 5, 60), row('a', 't2', 9, 0, 40), row('b', 't1', 10, 0, 30)])
    expect(out.map((s) => s.appUserId)).toEqual(['a', 'b'])
    expect(out[0]).toMatchObject({ percent: 70, accuracy: 74, seconds: 100 })
    expect(durationLabel(out[0].seconds)).toBe('1m 40s')
  })
})

describe('Malayalam', () => {
  const ai = { translate: async (qs: { text: string; options: string[]; explanation: string | null }[]) => qs.map((q) => ({ ...q, ml: { text: 'ചോദ്യം', options: q.options.map((_, i) => `ഉത്തരം ${i}`), explanation: 'കാരണം' }, note: null })) }
  it('keeps an edit made while the translation was on its way', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', Q)
    const slow = {
      translate: async (qs: Parameters<typeof ai.translate>[0]) => {
        state.questions[0] = { ...state.questions[0], text: 'Corrected?' }
        return ai.translate(qs)
      },
    }
    await translateQuestions(repo, slow, null)
    expect(state.questions[0]).toMatchObject({ text: 'Corrected?', textMl: null })
  })
  it('translates what is missing and shows it, without the explanation while the exam runs', async () => {
    const { repo } = fake()
    await addQuestion(repo, 't1', { ...Q, explanation: 'why' })
    expect(await translateQuestions(repo, ai, null)).toEqual({ translated: 1, remaining: 0 })
    await startTopicExam(repo, 't1', 'u1')
    const running = await getTopicExam(repo, 't1', 'u1')
    expect(running.state === 'running' && running.questions[0].ml).toEqual({ text: 'ചോദ്യം', options: ['ഉത്തരം 0', 'ഉത്തരം 1'], explanation: null })
  })
})

describe('repeats and order', () => {
  const rq = (text: string, options = ['a', 'b']) => ({ text, options, correctIndex: 0, explanation: null })
  const finder = (repeats: { n: number; same_as: number; same_option_order: boolean }[]) => ({ find: async () => repeats })

  it('keeps one question when a file is uploaded again in Malayalam, with both languages from the papers', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', rq('Capital of Kerala?', ['Kochi', 'Trivandrum']))
    await addQuestion(repo, 't1', rq('കേരളത്തിന്റെ തലസ്ഥാനം?', ['കൊച്ചി', 'തിരുവനന്തപുരം']))
    expect(await mergeRepeats(repo, finder([{ n: 2, same_as: 1, same_option_order: true }]), 't1', null)).toEqual({ removed: 1, paired: 1 })
    expect(state.questions).toHaveLength(1)
    expect(state.questions[0]).toMatchObject({ text: 'Capital of Kerala?', textMl: 'കേരളത്തിന്റെ തലസ്ഥാനം?' })
  })
  it('never merges questions whose numbers differ, whatever the model says', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', rq('Article 14?'))
    await addQuestion(repo, 't1', rq('Article 19?'))
    expect(await mergeRepeats(repo, finder([{ n: 2, same_as: 1, same_option_order: true }]), 't1', null)).toMatchObject({ removed: 0 })
    expect(state.questions).toHaveLength(2)
  })
  it('does not count a repeated upload in what it added', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', rq('Who wrote it?'))
    const out = await importPapers(repo, 'ml.pdf', async () => ({ topics: [{ title: 'Law', questions: [rq('ആരാണ് എഴുതിയത്?', ['എ', 'ബി'])] }], skipped: 0 }), {}, { finder: finder([{ n: 2, same_as: 1, same_option_order: true }]), actorId: null })
    expect(out).toMatchObject({ repeated: 1, topics: [{ added: 0 }] })
    expect(state.questions).toHaveLength(1)
  })
  it('moves a whole file first, until someone has started', async () => {
    const { repo, state } = fake()
    await importPapers(repo, 'a.pdf', async () => ({ topics: [{ title: 'Law', questions: [rq('one'), rq('two')] }], skipped: 0 }))
    await importPapers(repo, 'b.pdf', async () => ({ topics: [{ title: 'Law', questions: [rq('three')] }], skipped: 0 }))
    await reorderFiles(repo, 't1', ['b.pdf', 'a.pdf'])
    expect(state.questions.map((q) => q.text)).toEqual(['three', 'one', 'two'])
    await expect(reorderFiles(repo, 't1', ['a.pdf'])).rejects.toThrow(/reload/)
    await startTopicExam(repo, 't1', 'u1')
    await expect(reorderFiles(repo, 't1', ['a.pdf', 'b.pdf'])).rejects.toThrow(/locked/)
  })
  it('lists a student who sat nothing, with the exams they missed', () => {
    const out = summarizeResults([], [{ appUserId: 'a', name: 'Asha' }], [{ id: 't1', title: 'Law' }])
    expect(out).toMatchObject([{ name: 'Asha', score: 0, missed: ['Law'] }])
  })
  it('an upload never takes out questions that were already there', async () => {
    const { repo, state } = fake()
    await addQuestion(repo, 't1', rq('First wording'))
    await addQuestion(repo, 't1', rq('Second wording'))
    await importPapers(repo, 'f.pdf', async () => ({ topics: [{ title: 'Law', questions: [rq('Another')] }], skipped: 0 }), {}, { finder: finder([{ n: 2, same_as: 1, same_option_order: true }]), actorId: null })
    expect(state.questions.map((q) => q.text)).toEqual(['First wording', 'Second wording', 'Another'])
  })
})

describe('what a student is sent', () => {
  it('has no answer or explanation until they hand in', async () => {
    const { repo } = fake()
    await addQuestion(repo, 't1', { ...Q, explanation: 'It is the capital.' })
    for (const step of ['ready', 'running']) {
      const view = await getTopicExam(repo, 't1', 'u1')
      expect(view.state).toBe(step)
      expect(JSON.stringify(view)).not.toMatch(/correctIndex|It is the capital/)
      if (step === 'ready') await startTopicExam(repo, 't1', 'u1')
    }
  })
  it('lets the director give one attempt back', async () => {
    const { repo } = fake()
    await addQuestion(repo, 't1', Q)
    await startTopicExam(repo, 't1', 'u1')
    await submitTopicExam(repo, 't1', 'u1', [null], T0)
    await resetAttempt(repo, 't1', 'u1')
    expect((await getTopicExam(repo, 't1', 'u1')).state).toBe('ready')
    await expect(resetAttempt(repo, 't1', 'u1')).rejects.toThrow(/not found/)
  })
})
