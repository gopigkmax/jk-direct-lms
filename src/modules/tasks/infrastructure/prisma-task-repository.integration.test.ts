import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { taskRepository as repo } from './prisma-task-repository'
import { dateInIst, defaultWeekTasks } from '../domain/task'

/** Weekly exams against a real database, in a week far from any real one. Run with RUN_DB_TESTS=1. */
const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip
const MONDAY = '2099-01-05'

run('a weekly exam and its paper', () => {
  afterAll(async () => {
    await prisma.taskWeek.deleteMany({ where: { startsOn: MONDAY } })
    await prisma.$disconnect()
  })

  it('opens the day the paper is saved with its questions, and goes back when the paper is deleted', async () => {
    const week = await repo.createWeek(MONDAY, defaultWeekTasks(MONDAY))
    const exam = week.tasks.find((t) => t.kind === 'exam')!
    const opensOn = async () => (await repo.findTask(exam.id))!.opensOn
    expect(await opensOn()).toBe('2099-01-11')

    const q = (text: string) => ({ text, options: ['a', 'b'], correctIndex: 0, explanation: null })
    await repo.addQuestion(exam.id, q('By hand'))
    await repo.addPaper({ taskId: exam.id, storageKey: 'test/none.pdf', filename: 'none.pdf', questions: [] })
    expect(await opensOn()).toBe('2099-01-11')

    const paper = await repo.addPaper({ taskId: exam.id, storageKey: 'test/one.pdf', filename: 'one.pdf', questions: [q('P1'), q('P2')] })
    expect((await repo.listQuestions(exam.id)).map((x) => [x.position, x.text, x.paperId])).toEqual([[0, 'By hand', null], [1, 'P1', paper.id], [2, 'P2', paper.id]])
    expect(await opensOn()).toBe(dateInIst(paper.createdAt))
    const listed = (await repo.listWeeks({ includeDrafts: true })).find((w) => w.id === week.id)!
    expect(listed.tasks.find((t) => t.kind === 'exam')!.opensOn).toBe(dateInIst(paper.createdAt))
    expect(listed.tasks.find((t) => t.kind === 'maths')!.opensOn).toBe(MONDAY)

    await repo.deletePaper(paper.id)
    expect(await opensOn()).toBe('2099-01-11')
  }, 60_000)
})
