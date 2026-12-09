import { describe, expect, it } from 'vitest'
import {
  AWAY_DAYS,
  bankQuestionUsable,
  behindToday,
  cleanMessage,
  assistantSystemPrompt,
  coachSystemPrompt,
  contentPlan,
  dayRanges,
  conversationText,
  helloText,
  isAction,
  studentVibe,
  needsWelcomeBack,
  pickQuiz,
  weakSubjects,
  weakTopics,
  type PoolQuestion,
} from './companion'

const day = (n: number) => new Date(Date.UTC(2026, 11, n, 6))

describe('welcome back', () => {
  it('greets a student only after AWAY_DAYS away', () => {
    expect(
      needsWelcomeBack({
        lastStudyAt: day(1),
        lastWelcomeAt: null,
        now: day(1 + AWAY_DAYS),
      }),
    ).toBe(true)
    expect(
      needsWelcomeBack({
        lastStudyAt: day(1),
        lastWelcomeAt: null,
        now: day(AWAY_DAYS),
      }),
    ).toBe(false)
  })
  it('never for someone who has not studied yet', () => {
    expect(
      needsWelcomeBack({
        lastStudyAt: null,
        lastWelcomeAt: null,
        now: day(20),
      }),
    ).toBe(false)
  })
  it('only once per absence', () => {
    expect(
      needsWelcomeBack({
        lastStudyAt: day(1),
        lastWelcomeAt: day(7),
        now: day(9),
      }),
    ).toBe(false)
    // studied again after that welcome, then went away again: welcome again
    expect(
      needsWelcomeBack({
        lastStudyAt: day(8),
        lastWelcomeAt: day(7),
        now: day(14),
      }),
    ).toBe(true)
  })
})

describe('messages and buttons', () => {
  it('cleans and bounds a message', () => {
    expect(cleanMessage('  hello   there ')).toBe('hello there')
    expect(() => cleanMessage('   ')).toThrow(/Type a message/)
    expect(() => cleanMessage('x'.repeat(2000))).toThrow(/under/)
  })
  it('gives students coaching buttons and staff the class button', () => {
    expect(isAction('quiz', 'coach')).toBe(true)
    expect(isAction('behind', 'coach')).toBe(false)
    expect(isAction('behind', 'assistant')).toBe(true)
    expect(isAction('quiz', 'assistant')).toBe(false)
  })
})

describe('weak areas', () => {
  it('lists quick checks under 60%, worst first', () => {
    const out = weakTopics([
      { dayNumber: 1, title: 'Writs', score: 2, total: 5 },
      { dayNumber: 2, title: 'Rivers', score: 4, total: 5 },
      { dayNumber: 3, title: null, score: 1, total: 5 },
      { dayNumber: 4, title: 'Unseen', score: null, total: null },
    ])
    expect(out).toEqual([
      { dayNumber: 3, title: 'Day 3', pct: 20 },
      { dayNumber: 1, title: 'Writs', pct: 40 },
    ])
  })
  it('lists subjects averaging under 60%', () => {
    expect(
      weakSubjects([
        { name: 'Maths', bestAvg: 41.4 },
        { name: 'Polity', bestAvg: 80 },
        { name: 'Art', bestAvg: null },
      ]),
    ).toEqual([{ name: 'Maths', pct: 41 }])
  })
})

describe('quiz', () => {
  const q = (id: string, dayNumber: number): PoolQuestion => ({
    id,
    dayNumber,
    text: id,
    options: ['a', 'b', 'c', 'd'],
    correctIndex: 1,
    explanation: null,
  })
  const fixed = () => 0.5

  it('starts with weak days, at most two from one day', () => {
    const pool = [q('a1', 1), q('a2', 1), q('a3', 1), q('b1', 2), q('c1', 3), q('d1', 4), q('e1', 5)]
    const ids = pickQuiz(pool, [1], fixed).questions.map((x) => x.id)
    expect(ids).toHaveLength(5)
    expect(ids.slice(0, 2)).toEqual(['a1', 'a2'])
    expect(ids).not.toContain('a3')
  })
  it('fills up from one day when that is all there is', () => {
    expect(pickQuiz([q('a1', 1), q('a2', 1), q('a3', 1)], [], fixed).questions).toHaveLength(3)
  })
  it('skips broken questions', () => {
    expect(pickQuiz([{ ...q('x', 1), correctIndex: 9 }], [], fixed).questions).toEqual([])
  })
  it('keeps exam questions out until that exam can no longer be spoiled', () => {
    const none = new Set<number>()
    expect(bankQuestionUsable(null, 3, none)).toBe(true)
    expect(bankQuestionUsable('daily', 3, none)).toBe(true)
    // Day 25 is a mega exam with a 5-day window: open on days 25–29.
    expect(bankQuestionUsable('exam-25', 20, none)).toBe(false)
    expect(bankQuestionUsable('exam-25', 26, none)).toBe(false)
    expect(bankQuestionUsable('exam-25', 26, new Set([25]))).toBe(true)
    expect(bankQuestionUsable('exam-25', 30, none)).toBe(true)
    expect(bankQuestionUsable('exam-7', 30, none)).toBe(false)
    expect(bankQuestionUsable('junk', 30, none)).toBe(false)
  })
})

describe('who is behind', () => {
  it('lists started students not done today, most missed first', () => {
    const card = behindToday('LDC', [
      {
        appUserId: '1',
        name: 'Anu',
        doneToday: false,
        missedDays: 1,
        begun: true,
      },
      {
        appUserId: '2',
        name: 'Fahad',
        doneToday: false,
        missedDays: 3,
        begun: true,
      },
      {
        appUserId: '3',
        name: 'Sneha',
        doneToday: true,
        missedDays: 0,
        begun: true,
      },
      {
        appUserId: '4',
        name: 'New',
        doneToday: false,
        missedDays: 0,
        begun: false,
      },
    ])
    expect(card.total).toBe(3)
    expect(card.notDoneToday.map((s) => s.name)).toEqual(['Fahad', 'Anu'])
  })
})

describe('the brief', () => {
  const ctx = {
    name: 'Anu',
    programme: 'LDC 2026',
    targetExam: 'LDC',
    currentDay: 34,
    today: { title: 'Writs', keyFacts: ['Art. 32'], notes: 'notes' },
    streak: 5,
    weak: [],
    weakSubjects: [],
    vibe: 'steady' as const,
  }
  it('allows one casual line only in the first reply of the day', () => {
    expect(coachSystemPrompt(ctx, true)).toMatch(/ONE short, light, friendly line/)
    expect(coachSystemPrompt(ctx, false)).not.toMatch(/ONE short, light/)
    expect(coachSystemPrompt(ctx, true)).toMatch(/never "bro"/)
  })
  it('grounds answers in the day’s notes', () => {
    expect(coachSystemPrompt(ctx, false)).toContain("Today's topic: Writs")
  })
  it('folds the history into the message', () => {
    expect(
      conversationText(
        [
          { author: 'me', body: 'hi' },
          { author: 'mithra', body: 'hello' },
        ],
        'q',
      ),
    ).toBe('Conversation so far:\nThem: hi\nMithra: hello\n\nTheir new message:\nq')
    expect(conversationText([], 'q')).toBe('q')
  })
})

describe('tone', () => {
  it('reads how a student is doing', () => {
    expect(studentVibe({ started: false, missedLastWeek: 0, avgScorePct: null, streak: 0 })).toBe('new')
    expect(studentVibe({ started: true, missedLastWeek: 3, avgScorePct: 90, streak: 0 })).toBe('irregular')
    expect(studentVibe({ started: true, missedLastWeek: 0, avgScorePct: 40, streak: 2 })).toBe('struggling')
    expect(studentVibe({ started: true, missedLastWeek: 0, avgScorePct: 70, streak: 6 })).toBe('flying')
    expect(studentVibe({ started: true, missedLastWeek: 1, avgScorePct: 70, streak: 2 })).toBe('steady')
  })
  it('gives an irregular student a friendly telling-off and staff one helpful line', () => {
    const morning = new Date('2026-12-09T03:30:00Z') // 9:00 IST
    expect(helloText('coach', 'Anu', morning, () => 0, 'irregular')).toMatch(/^Anu, ithu sheri aakilla ketto!/)
    const staff = helloText('assistant', 'Max', morning, () => 0)
    expect(staff).toMatch(/^Good morning, Max\. Busy day\? Kuzhappamilla/)
    expect(staff).not.toMatch(/chaya/i)
  })
  it('keeps staff answers to solutions, with the real names', () => {
    const p = assistantSystemPrompt({ name: 'Max', programme: 'LDC', started: 4, doneToday: 1, needsAttention: 1, avgAttendance: 80, behind: [{ name: 'Fahad', missed: 3 }], top: [], content: null })
    expect(p).toContain('Fahad (3)')
    expect(p).toMatch(/Never ask casual or personal questions/)
  })
})

describe('content plan', () => {
  it('counts what staff still have to add, in day ranges', () => {
    const days = [
      { dayNumber: 1, hasNotes: true, questions: 10 },
      { dayNumber: 2, hasNotes: true, questions: 0 },
      { dayNumber: 3, hasNotes: false, questions: 5 },
    ]
    const plan = contentPlan(days, [{ dayNumber: 5, questions: 100 }], 10)
    expect(plan.ready).toBe(1)
    expect(dayRanges(plan.notAdded)).toBe('4–10')
    expect(plan.noQuestions).toEqual([2])
    expect(plan.noNotes).toEqual([3])
    expect(dayRanges([1, 2, 3, 7, 9, 10])).toBe('1–3, 7, 9–10')
  })
  it('lets Mithra answer "how many days are left to add?" for staff', () => {
    const content = contentPlan([{ dayNumber: 1, hasNotes: true, questions: 3 }], [], 90)
    const p = assistantSystemPrompt({ name: 'Max', programme: 'LDC', started: 4, doneToday: 1, needsAttention: 0, avgAttendance: null, behind: [], top: [], content })
    expect(p).toContain('1 of 90 days added')
    expect(p).toContain('Days still to add (89): 2–90')
    expect(p).toMatch(/never send them to "the office"/)
  })
})
