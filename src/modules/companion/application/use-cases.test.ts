import { describe, expect, it } from 'vitest'
import { DAILY_AI_LIMIT, type CompanionMessageEntity } from '../domain/companion'
import type { CompanionRepository, StudyFacts } from './ports'
import { openChat, runAction, sendMessage, type CompanionDeps, type CompanionPerson } from './use-cases'

function fakeRepo(seed: CompanionMessageEntity[] = []) {
  const rows = [...seed]
  const repo: CompanionRepository = {
    listRecent: async (id, limit) => rows.filter((r) => r.appUserId === id).slice(-limit),
    add: async (m) => {
      const row = {
        id: `m${rows.length}`,
        data: null,
        usedAi: false,
        createdAt: new Date('2026-12-09T06:00:00Z'),
        ...m,
      } as CompanionMessageEntity
      rows.push(row)
      return row
    },
    countAiSince: async (id, since) => rows.filter((r) => r.appUserId === id && r.usedAi && r.createdAt >= since).length,
    lastOfKind: async (id, kind) => rows.filter((r) => r.appUserId === id && r.kind === kind).at(-1)?.createdAt ?? null,
  }
  return { rows, repo }
}

const facts = (over: Partial<StudyFacts> = {}): StudyFacts => ({
  coachContext: async (_id, name) => ({
    name,
    programme: null,
    targetExam: null,
    currentDay: null,
    today: null,
    streak: null,
    weak: [],
    weakSubjects: [],
    vibe: 'steady',
  }),
  assistantContext: async (name) => ({
    name,
    programme: null,
    started: null,
    doneToday: null,
    needsAttention: null,
    avgAttendance: null,
    behind: [],
    top: [],
    content: null,
  }),
  weakAreas: async () => ({
    topics: [],
    subjects: [],
    missedDays: [],
    examPct: null,
  }),
  todayTopic: async () => ({
    dayNumber: 3,
    title: 'Writs',
    href: '/d/3',
    done: false,
  }),
  quizPool: async () => ({ pool: [], weakDays: [] }),
  behind: async () => null,
  briefing: async () => ({ programme: 'LDC', started: 4, doneToday: 1, avgAttendance: 80, needsAttention: 1, behind: [{ name: 'Fahad', missed: 3 }], behindCount: 3 }),
  top: async () => null,
  vibe: async () => 'irregular',
  lastStudyAt: async () => null,
  ...over,
})

const anu: CompanionPerson = { appUserId: 'u1', name: 'Anu R', mode: 'coach' }

function deps(repo: CompanionRepository, over: Partial<CompanionDeps> = {}): CompanionDeps & { systems: string[] } {
  const systems: string[] = []
  return {
    repo,
    facts: facts(),
    responder: {
      reply: async ({ system }) => (systems.push(system), 'Art. 32 is for the Supreme Court.'),
    },
    now: () => new Date('2026-12-09T06:00:00Z'),
    today: () => '2026-12-09',
    systems,
    ...over,
  }
}

describe('companion use-cases', () => {
  it('saves the question and the AI answer, and counts it', async () => {
    const { repo, rows } = fakeRepo()
    const out = await sendMessage(deps(repo), anu, '  what is art 32 ')
    expect(out.added.map((m) => [m.author, m.body])).toEqual([
      ['me', 'what is art 32'],
      ['mithra', 'Art. 32 is for the Supreme Court.'],
    ])
    expect(rows[1].usedAi).toBe(true)
    expect(out.aiLeft).toBe(DAILY_AI_LIMIT.coach - 1)
  })

  it('allows the casual line only in the first reply of the day', async () => {
    const { repo } = fakeRepo()
    const d = deps(repo)
    await sendMessage(d, anu, 'one')
    await sendMessage(d, anu, 'two')
    expect(d.systems[0]).toMatch(/ONE short, light, friendly line/)
    expect(d.systems[1]).not.toMatch(/ONE short, light/)
  })

  it('stops at the daily limit without calling the AI', async () => {
    const used = Array.from(
      { length: DAILY_AI_LIMIT.coach },
      (_, i) =>
        ({
          id: `x${i}`,
          appUserId: 'u1',
          author: 'mithra',
          kind: 'text',
          body: 'a',
          data: null,
          usedAi: true,
          createdAt: new Date('2026-12-09T05:00:00Z'),
        }) as CompanionMessageEntity,
    )
    const { repo, rows } = fakeRepo(used)
    let called = false
    await expect(sendMessage(deps(repo, { responder: { reply: async () => ((called = true), '') } }), anu, 'hi')).rejects.toThrow(/today's questions/)
    expect(called).toBe(false)
    expect(rows).toHaveLength(DAILY_AI_LIMIT.coach)
  })

  it('saves nothing when the AI call fails', async () => {
    const { repo, rows } = fakeRepo()
    await expect(
      sendMessage(
        deps(repo, {
          responder: { reply: () => Promise.reject(new Error('down')) },
        }),
        anu,
        'hi',
      ),
    ).rejects.toThrow('down')
    expect(rows).toEqual([])
  })

  it('answers a button from the app data without the AI', async () => {
    const { repo } = fakeRepo()
    let called = false
    const out = await runAction(deps(repo, { responder: { reply: async () => ((called = true), '') } }), anu, 'today')
    expect(called).toBe(false)
    expect(out.added[0].body).toBe("Today's topic")
    expect(out.added[1].kind).toBe('today')
    expect(out.added[1].body).toContain('Day 3 — Writs')
  })

  it('welcomes a student back once after days away', async () => {
    const { repo } = fakeRepo()
    const d = deps(repo, {
      facts: facts({
        lastStudyAt: async () => new Date('2026-12-03T06:00:00Z'),
      }),
    })
    const first = await openChat(d, anu)
    expect(first.messages.map((m) => m.kind)).toEqual(['welcome'])
    expect(first.messages[0].body).toMatch(/^Kure divasam aayallo, Anu! 6 days/)
    const again = await openChat(d, anu)
    expect(again.messages).toHaveLength(1)
  })

  it('greets staff once a day with the class at a glance, never chasing them', async () => {
    const { repo } = fakeRepo()
    const d = deps(repo, { facts: facts({ lastStudyAt: async () => new Date('2026-11-01T06:00:00Z') }) })
    const max = { ...anu, mode: 'assistant' as const }
    const chat = await openChat(d, max)
    expect(chat.messages.map((m) => m.kind)).toEqual(['hello', 'briefing'])
    expect(chat.messages[1].body).toContain('**1 of 4** have finished')
    expect(chat.messages[1].data).toMatchObject({ actions: ['behind', 'top'] })
    expect((await openChat(d, max)).messages).toHaveLength(2)
  })

  it('says hello to a student with their option buttons, in the tone that fits them', async () => {
    const { repo } = fakeRepo()
    const chat = await openChat(deps(repo, { random: () => 0 }), anu)
    expect(chat.messages.map((m) => m.kind)).toEqual(['hello'])
    expect(chat.messages[0].body).toMatch(/^Anu, ithu sheri aakilla ketto!/)
    expect(chat.messages[0].data).toEqual({ actions: ['today', 'quiz', 'weak'] })
  })

  it('reads an attached photo with the question and notes it on the message', async () => {
    const { repo } = fakeRepo()
    let sent: unknown
    const d = deps(repo, { responder: { reply: async (input) => ((sent = input.files), 'That is Article 32.') } })
    const photo = { bytes: new Uint8Array([1]), contentType: 'image/jpeg', fileName: 'q.jpg' }
    const out = await sendMessage(d, anu, '', photo)
    expect(sent).toEqual([photo])
    expect(out.added[0].body).toBe('Please explain this.')
    expect(out.added[0].data).toEqual({ attachment: { name: 'q.jpg', image: true } })
  })
})
