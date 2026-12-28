import { describe, expect, it } from 'vitest'
import { summarizeResults, topicMarks, type ResultRow } from './advanced-topics'

const row = (topicId: string): ResultRow => ({ appUserId: 'a', name: 'Anu', topicId, topic: topicId.toUpperCase(), score: 5, total: 10, correct: 5, wrong: 0, seconds: 60, at: new Date(0) })

describe('topicMarks', () => {
  it('follows the course order, marks unwritten topics, and keeps marks from closed ones', () => {
    const [s] = summarizeResults([row('gone'), row('b')])
    const cells = topicMarks(s, [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }])
    expect(cells.map((c) => [c.title, c.result?.score ?? null])).toEqual([['A', null], ['B', 5], ['GONE', 5]])
  })
})
