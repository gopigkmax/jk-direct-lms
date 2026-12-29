import { prisma } from '@/lib/db'
import type { ExamTranslationRepository } from '../application/translate-questions'

const select = { id: true, text: true, options: true, explanation: true, mlNote: true } as const

/** The questions of both kinds of exam that still have one language only. */
export const examTranslationRepository: ExamTranslationRepository = {
  async listWaiting(today, subjects) {
    const [weekly, monthly] = await Promise.all([
      prisma.taskQuestion.findMany({ where: { textMl: null, task: { kind: 'exam', dueOn: { gte: today } } }, orderBy: [{ createdAt: 'asc' }, { position: 'asc' }], select }),
      prisma.monthlyExamQuestion.findMany({ where: { textMl: null, exam: { subject: { in: subjects }, closesOn: { gte: today } } }, orderBy: [{ createdAt: 'asc' }, { position: 'asc' }], select }),
    ])
    return [...weekly.map((q) => ({ ...q, exam: 'weekly' as const })), ...monthly.map((q) => ({ ...q, exam: 'monthly' as const }))]
  },

  async save({ exam, id, text, options }, data) {
    const where = { id, text, options: { equals: options } }
    if (exam === 'weekly') await prisma.taskQuestion.updateMany({ where, data })
    else await prisma.monthlyExamQuestion.updateMany({ where, data })
  },
}
