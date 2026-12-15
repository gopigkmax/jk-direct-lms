import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from '@/lib/db'
import { PrismaProgrammeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'
import { deactivatedPersonIds } from './deactivated-people'

/** Real Postgres round trip: a deactivated person drops out of class-wide results and comes back on reactivation. Skipped unless RUN_DB_TESTS=1. */
const runDb = process.env.RUN_DB_TESTS === '1'
const TAG = `it-deact-${Date.now()}`

describe.skipIf(!runDb)('deactivated people in class-wide results (integration)', () => {
  afterAll(async () => {
    await prisma.programme.deleteMany({ where: { title: TAG } })
    await prisma.monthlyExam.deleteMany({ where: { month: TAG } })
    await prisma.appUser.deleteMany({ where: { email: { endsWith: `@${TAG}.test` } } })
  })

  it('leaves them out of enrolments and monthly exam results, and restores them when reactivated', { timeout: 60_000 }, async () => {
    const real = await prisma.appUser.create({ data: { email: `real@${TAG}.test`, name: 'Real Student', role: 'student' } })
    const test = await prisma.appUser.create({ data: { email: `test@${TAG}.test`, name: 'Test Student', role: 'student' } })
    const programme = await prisma.programme.create({ data: { title: TAG } })
    for (const u of [real, test]) await prisma.enrolment.create({ data: { programmeId: programme.id, appUserId: u.id, startsOn: '2026-01-01' } })
    const exam = await prisma.monthlyExam.create({ data: { month: TAG, opensOn: '2026-01-01', closesOn: '2026-01-02' } })
    for (const u of [real, test]) await prisma.monthlyExamAttempt.create({ data: { examId: exam.id, appUserId: u.id, score: 5, total: 10, correct: 5, wrong: 5, answers: [] } })

    const repo = new PrismaProgrammeRepository()
    const enrolled = async () => (await repo.listEnrolments(programme.id)).map((e) => e.appUserId).sort()
    const results = async () => (await monthlyExamRepository.listResults(exam.id)).map((r) => r.appUserId).sort()
    expect(await enrolled()).toEqual([real.id, test.id].sort())
    expect(await results()).toEqual([real.id, test.id].sort())

    await prisma.appUser.update({ where: { id: test.id }, data: { status: 'deactivated' } })
    expect(await deactivatedPersonIds()).toContain(test.id)
    expect(await enrolled()).toEqual([real.id])
    expect(await results()).toEqual([real.id])

    await prisma.appUser.update({ where: { id: test.id }, data: { status: 'active' } })
    expect(await enrolled()).toEqual([real.id, test.id].sort())
  })
})
