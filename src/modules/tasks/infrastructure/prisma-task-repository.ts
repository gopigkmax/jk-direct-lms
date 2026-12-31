import { prisma } from '@/lib/db'
import { withImplied } from '@/modules/access/permissions'
import type { TaskRepository, WeekWithTasks } from '../application/ports'
import { TASK_KINDS, TaskConflictError, examOpensOn, isTaskKind, type TaskAttemptEntity, type TaskKind, type WeeklyTaskEntity } from '../domain/task'

const fileSelect = { id: true, taskId: true, appUserId: true, filename: true, contentType: true, bytes: true, pageCount: true, createdAt: true } as const

/** A changed question's Malayalam no longer matches it. */
const NO_SECOND_LANGUAGE = { textMl: null, optionsMl: [], explanationMl: null, mlNote: null }

/** A task's first paper that still has questions: the day it came in is the day the exam opens. */
const withFirstPaper = { papers: { where: { questions: { some: {} } }, orderBy: { createdAt: 'asc' }, take: 1, select: { createdAt: true } } } as const

type TaskRow = Omit<WeeklyTaskEntity, 'kind'> & { kind: string; papers?: { createdAt: Date }[] }
const kindOf = (kind: string): TaskKind => (isTaskKind(kind) ? kind : 'current_affairs')
const toTask = (t: TaskRow): WeeklyTaskEntity => ({
  id: t.id,
  weekId: t.weekId,
  kind: kindOf(t.kind),
  title: t.title,
  note: t.note,
  opensOn: examOpensOn({ kind: kindOf(t.kind), opensOn: t.opensOn }, t.papers?.[0]?.createdAt ?? null),
  dueOn: t.dueOn,
  target: t.target,
  durationMinutes: t.durationMinutes,
})
const byKind = (a: WeeklyTaskEntity, b: WeeklyTaskEntity) => TASK_KINDS.indexOf(a.kind) - TASK_KINDS.indexOf(b.kind)

type WeekRow = { id: string; startsOn: string; published: boolean; tasks: TaskRow[] }
const toWeek = (w: WeekRow): WeekWithTasks => ({ id: w.id, startsOn: w.startsOn, published: w.published, tasks: w.tasks.map(toTask).sort(byKind) })

type AttemptDb = Omit<TaskAttemptEntity, 'answers'> & { answers: unknown }
const toAttempt = (r: AttemptDb): TaskAttemptEntity => ({ ...r, answers: (Array.isArray(r.answers) ? r.answers : []) as (number | null)[] })

const forUser = (appUserId?: string) => (appUserId ? { appUserId } : {})

/** The only place in the tasks module that knows about Prisma. */
export class PrismaTaskRepository implements TaskRepository {
  async listWeeks(opts: { includeDrafts: boolean }) {
    // Read side by side, not each after the one before (which is what a nested include does): every board waits for this.
    const [weeks, tasks, papers] = await Promise.all([
      prisma.taskWeek.findMany({ where: opts.includeDrafts ? {} : { published: true }, orderBy: { startsOn: 'desc' } }),
      prisma.weeklyTask.findMany(),
      prisma.taskPaper.groupBy({ by: ['taskId'], where: { questions: { some: {} } }, _min: { createdAt: true } }),
    ])
    const firstPaper = new Map(papers.map((p) => [p.taskId, p._min.createdAt]))
    return weeks.map((w) =>
      toWeek({
        ...w,
        tasks: tasks
          .filter((t) => t.weekId === w.id)
          .map((t) => {
            const at = firstPaper.get(t.id)
            return { ...t, papers: at ? [{ createdAt: at }] : [] }
          }),
      }),
    )
  }

  async createWeek(startsOn: string, tasks: Omit<WeeklyTaskEntity, 'id' | 'weekId'>[]) {
    try {
      const w = await prisma.taskWeek.create({ data: { startsOn, published: true, tasks: { create: tasks } }, include: { tasks: true } })
      return toWeek(w)
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new TaskConflictError('that week already exists')
      throw e
    }
  }

  async findTask(id: string) {
    const t = await prisma.weeklyTask.findUnique({ where: { id }, include: { week: true, ...withFirstPaper } })
    if (!t) return null
    const { week, ...task } = t
    return { ...toTask(task), week: { id: week.id, startsOn: week.startsOn, published: week.published } }
  }

  async updateTask(id: string, data: Pick<WeeklyTaskEntity, 'note' | 'opensOn' | 'dueOn' | 'target' | 'durationMinutes'>) {
    await prisma.weeklyTask.update({ where: { id }, data })
  }

  async listStudents() {
    // A student is an active person whose role can see tasks but not manage them (staff manage).
    const roles = await prisma.role.findMany({ select: { key: true, permissionKeys: true } })
    const studentRoles = roles
      .filter((r) => r.key !== 'super_admin')
      .filter((r) => {
        const keys = withImplied(r.permissionKeys)
        return keys.includes('task:view') && !keys.includes('task:manage')
      })
      .map((r) => r.key)
    if (studentRoles.length === 0) return []
    return prisma.appUser.findMany({
      where: { status: 'active', role: { in: studentRoles } },
      select: { id: true, email: true, name: true },
      orderBy: [{ name: 'asc' }, { email: 'asc' }],
    })
  }

  findPerson(id: string) {
    return prisma.appUser.findUnique({ where: { id }, select: { id: true, email: true, name: true } })
  }

  async personSince(id: string) {
    const row = await prisma.appUser.findUnique({ where: { id }, select: { createdAt: true } })
    return row?.createdAt ?? null
  }

  listFiles(taskIds: string[], appUserId?: string) {
    return prisma.taskFile.findMany({ where: { taskId: { in: taskIds }, ...forUser(appUserId) }, select: fileSelect, orderBy: { createdAt: 'asc' } })
  }

  findFile(id: string) {
    return prisma.taskFile.findUnique({ where: { id }, select: { ...fileSelect, storageKey: true } })
  }

  addFile(data: { taskId: string; appUserId: string; storageKey: string; filename: string; contentType: string; bytes: number; pageCount: number }) {
    return prisma.taskFile.create({ data, select: fileSelect })
  }

  async deleteFile(id: string) {
    await prisma.taskFile.delete({ where: { id } })
  }

  async listReviews(taskIds: string[], appUserId?: string) {
    const rows = await prisma.taskReview.findMany({ where: { taskId: { in: taskIds }, ...forUser(appUserId) } })
    return rows.map((r) => ({ taskId: r.taskId, appUserId: r.appUserId, status: r.status === 'checked' ? ('checked' as const) : ('redo' as const), remark: r.remark, reviewedAt: r.reviewedAt }))
  }

  async saveReview(data: { taskId: string; appUserId: string; status: 'checked' | 'redo'; remark: string | null; reviewedById: string | null }) {
    const now = new Date()
    await prisma.taskReview.upsert({
      where: { taskId_appUserId: { taskId: data.taskId, appUserId: data.appUserId } },
      create: { ...data, reviewedAt: now },
      update: { status: data.status, remark: data.remark, reviewedById: data.reviewedById, reviewedAt: now },
    })
  }

  listQuestions(taskId: string) {
    return prisma.taskQuestion.findMany({ where: { taskId }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] })
  }

  async countQuestions(taskIds: string[]) {
    const rows = await prisma.taskQuestion.groupBy({ by: ['taskId'], where: { taskId: { in: taskIds } }, _count: { _all: true } })
    return new Map(rows.map((r) => [r.taskId, r._count._all]))
  }

  async addQuestion(taskId: string, data: { text: string; options: string[]; correctIndex: number; explanation: string | null }) {
    return prisma.taskQuestion.create({ data: { ...data, taskId, position: await this.nextPosition(taskId) } })
  }

  private async nextPosition(taskId: string) {
    const last = await prisma.taskQuestion.findFirst({ where: { taskId }, orderBy: { position: 'desc' }, select: { position: true } })
    return (last?.position ?? -1) + 1
  }

  async updateQuestion(taskId: string, questionId: string, { text, options, correctIndex, explanation }: { text: string; options: string[]; correctIndex: number; explanation: string | null }) {
    const { count } = await prisma.taskQuestion.updateMany({ where: { id: questionId, taskId }, data: { text, options, correctIndex, explanation, ...NO_SECOND_LANGUAGE } })
    return count > 0
  }

  async deleteQuestion(taskId: string, questionId: string) {
    const { count } = await prisma.taskQuestion.deleteMany({ where: { id: questionId, taskId } })
    return count > 0
  }

  listPapers(taskId: string) {
    return prisma.taskPaper.findMany({ where: { taskId }, orderBy: { createdAt: 'asc' } })
  }

  async addPaper({ questions, ...paper }: Parameters<TaskRepository['addPaper']>[0]) {
    const from = await this.nextPosition(paper.taskId)
    const data = questions.map((q, i) => ({ text: q.text, options: q.options, correctIndex: q.correctIndex, explanation: q.explanation, taskId: paper.taskId, position: from + i }))
    return prisma.taskPaper.create({ data: { ...paper, questions: { createMany: { data } } } })
  }

  async deletePaper(paperId: string) {
    // Its questions go with it (onDelete: Cascade).
    await prisma.taskPaper.delete({ where: { id: paperId } })
  }

  async deleteLooseQuestions(taskId: string) {
    const { count } = await prisma.taskQuestion.deleteMany({ where: { taskId, paperId: null } })
    return count
  }

  async startExam(taskId: string, appUserId: string) {
    const row = await prisma.taskExamStart.upsert({
      where: { taskId_appUserId: { taskId, appUserId } },
      create: { taskId, appUserId },
      update: {},
    })
    return row.startedAt
  }

  listStarts(taskIds: string[], appUserId?: string) {
    return prisma.taskExamStart.findMany({ where: { taskId: { in: taskIds }, ...forUser(appUserId) } })
  }

  async listAttempts(taskIds: string[], appUserId?: string) {
    const rows = await prisma.taskAttempt.findMany({ where: { taskId: { in: taskIds }, ...forUser(appUserId) } })
    return rows.map(toAttempt)
  }

  async saveAttempt(data: Omit<TaskAttemptEntity, 'id' | 'createdAt'>) {
    try {
      return toAttempt(await prisma.taskAttempt.create({ data }))
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new TaskConflictError('you have already sat this exam')
      throw e
    }
  }
}

export const taskRepository: TaskRepository = new PrismaTaskRepository()
