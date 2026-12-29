import { describe, expect, it } from 'vitest'
import type { PersonRef, StoredTaskFile, TaskPaperRow, TaskQuestionRow, TaskRepository, WeekWithTasks } from './ports'
import {
  BOARD_PAST_WEEKS,
  LOOSE_QUESTIONS,
  addExamQuestion,
  deleteExamPaper,
  authoriseTaskFile,
  ensureWeeks,
  examPaperFolder,
  readExamPaper,
  saveExamPaper,
  updateExamQuestion,
  getStaffBoard,
  getStudentBoard,
  getStudentExam,
  prepareTaskUpload,
  registerTaskFile,
  removeMyFile,
  reviewSubmission,
  startTaskExam,
  submitTaskExam,
  updateTask,
} from './use-cases'
import { TaskConflictError, TaskNotFoundError, TaskValidationError, examOpensOn, type TaskAttemptEntity, type TaskReviewEntity, type WeeklyTaskEntity } from '../domain/task'

function fakeRepo(students: PersonRef[]) {
  const weeks: WeekWithTasks[] = []
  const files: StoredTaskFile[] = []
  const reviews: TaskReviewEntity[] = []
  const questions: TaskQuestionRow[] = []
  const papers: TaskPaperRow[] = []
  const starts: { taskId: string; appUserId: string; startedAt: Date }[] = []
  const attempts: TaskAttemptEntity[] = []
  let n = 0
  const id = () => `id${++n}`
  const allTasks = () => weeks.flatMap((w) => w.tasks)
  /** As the real repository does: an exam's opening day follows its first paper that still has questions. */
  const opened = (t: WeeklyTaskEntity) => ({ ...t, opensOn: examOpensOn(t, papers.find((p) => p.taskId === t.id && questions.some((q) => q.paperId === p.id))?.createdAt ?? null) })
  const repo: TaskRepository = {
    async listWeeks({ includeDrafts }) {
      return weeks.filter((w) => includeDrafts || w.published).sort((a, b) => b.startsOn.localeCompare(a.startsOn)).map((w) => ({ ...w, tasks: w.tasks.map(opened) }))
    },
    async createWeek(startsOn, tasks) {
      if (weeks.some((w) => w.startsOn === startsOn)) throw new TaskConflictError('exists')
      const wid = id()
      const w = { id: wid, startsOn, published: true, tasks: tasks.map((t) => ({ ...t, id: id(), weekId: wid })) }
      weeks.push(w)
      return w
    },
    async findTask(tid) {
      const w = weeks.find((x) => x.tasks.some((t) => t.id === tid))
      const t = w?.tasks.find((x) => x.id === tid)
      return w && t ? { ...opened(t), week: { id: w.id, startsOn: w.startsOn, published: w.published } } : null
    },
    async updateTask(tid, data) {
      Object.assign(allTasks().find((t) => t.id === tid)!, data)
    },
    async listStudents() {
      return students
    },
    async findPerson(pid) {
      return students.find((s) => s.id === pid) ?? null
    },
    async personSince() {
      return null
    },
    async listFiles(ids, uid) {
      return files.filter((f) => ids.includes(f.taskId) && (!uid || f.appUserId === uid))
    },
    async findFile(fid) {
      return files.find((f) => f.id === fid) ?? null
    },
    async addFile(data) {
      const f = { ...data, id: id(), createdAt: clock.now }
      files.push(f)
      return f
    },
    async deleteFile(fid) {
      files.splice(files.findIndex((f) => f.id === fid), 1)
    },
    async listReviews(ids, uid) {
      return reviews.filter((r) => ids.includes(r.taskId) && (!uid || r.appUserId === uid))
    },
    async saveReview(d) {
      const i = reviews.findIndex((r) => r.taskId === d.taskId && r.appUserId === d.appUserId)
      const row = { taskId: d.taskId, appUserId: d.appUserId, status: d.status, remark: d.remark, reviewedAt: clock.now }
      if (i >= 0) reviews[i] = row
      else reviews.push(row)
    },
    async listQuestions(tid) {
      return questions.filter((q) => q.taskId === tid)
    },
    async countQuestions(ids) {
      return new Map(ids.map((i) => [i, questions.filter((q) => q.taskId === i).length]))
    },
    async addQuestion(tid, d) {
      const q = { ...d, paperId: null, id: id(), taskId: tid, position: questions.length }
      questions.push(q)
      return q
    },
    async updateQuestion(tid, qid, data) {
      return !!questions.filter((q) => q.id === qid && q.taskId === tid).map((q) => Object.assign(q, data))[0]
    },
    async deleteQuestion(tid, qid) {
      const i = questions.findIndex((q) => q.id === qid && q.taskId === tid)
      if (i < 0) return false
      questions.splice(i, 1)
      return true
    },
    async listPapers(tid) {
      return papers.filter((p) => p.taskId === tid)
    },
    async addPaper({ questions: read, ...d }) {
      const p = { ...d, id: id(), createdAt: clock.now }
      papers.push(p)
      for (const q of read) questions.push({ ...q, paperId: p.id, id: id(), taskId: d.taskId, position: questions.length })
      return p
    },
    async deletePaper(pid) {
      papers.splice(papers.findIndex((p) => p.id === pid), 1)
      questions.splice(0, questions.length, ...questions.filter((q) => q.paperId !== pid))
    },
    async deleteLooseQuestions(tid) {
      const before = questions.length
      questions.splice(0, questions.length, ...questions.filter((q) => q.taskId !== tid || q.paperId))
      return before - questions.length
    },
    async startExam(tid, uid) {
      const s = starts.find((x) => x.taskId === tid && x.appUserId === uid)
      if (s) return s.startedAt
      starts.push({ taskId: tid, appUserId: uid, startedAt: clock.now })
      return clock.now
    },
    async listStarts(ids, uid) {
      return starts.filter((s) => ids.includes(s.taskId) && (!uid || s.appUserId === uid))
    },
    async listAttempts(ids, uid) {
      return attempts.filter((a) => ids.includes(a.taskId) && (!uid || a.appUserId === uid))
    },
    async saveAttempt(d) {
      if (attempts.some((a) => a.taskId === d.taskId && a.appUserId === d.appUserId)) throw new TaskConflictError('again')
      const a = { ...d, id: id(), createdAt: clock.now }
      attempts.push(a)
      return a
    },
  }
  const clock = { now: new Date('2026-11-24T06:00:00Z') }
  return { repo, clock, weeks }
}

const TUESDAY = '2026-11-24'
const anu = { id: 'anu', email: 'anu@x.in', name: 'Anu' }
const binu = { id: 'binu', email: 'binu@x.in', name: 'Binu' }
const file = (storageKey: string) => ({ storageKey, filename: 'paper.pdf' })
const kind = (w: WeekWithTasks, k: WeeklyTaskEntity['kind']) => w.tasks.find((t) => t.kind === k)!

/** The week of Mon 23 Nov 2026, created by the board on Tue 24 Nov. */
async function setup() {
  const f = fakeRepo([anu, binu])
  const weeks = await ensureWeeks(f.repo, '2026-11-24')
  return { ...f, week: weeks.find((w) => w.startsOn === '2026-11-23')! }
}

/** Read a paper, then press Save on what was read. */
async function importExamQuestions(repo: Parameters<typeof readExamPaper>[0], taskId: string, paper: { storageKey: string; filename: string }, read: Parameters<typeof readExamPaper>[3], today: string) {
  const { questions, skipped } = await readExamPaper(repo, taskId, paper.storageKey, read, today)
  // A question on a paper has four choices; the samples here give fewer.
  const four = questions.map((q) => ({ ...q, options: [...q.options, 'w', 'x', 'y', 'z'].slice(0, 4) }))
  return { ...(await saveExamPaper(repo, taskId, paper, four, today)), skipped }
}

describe('weeks run by themselves', () => {
  it('creates this week and next week on the first visit, live, with four tasks each', async () => {
    const { repo } = fakeRepo([anu])
    const weeks = await ensureWeeks(repo, '2026-11-26')
    expect(weeks.map((w) => w.startsOn)).toEqual(['2026-11-23', '2026-11-30'])
    expect(weeks.every((w) => w.published && w.tasks.length === 4)).toBe(true)
    expect((await ensureWeeks(repo, '2026-11-26')).length).toBe(2) // idempotent
  })

  it('keeps every week since the first, and adds the new one as time moves on', async () => {
    const { repo } = fakeRepo([anu])
    await ensureWeeks(repo, '2026-11-26')
    const later = await ensureWeeks(repo, '2026-12-16')
    expect(later.map((w) => w.startsOn)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21'])
  })

  it('shows at most a few past weeks on the board', async () => {
    const { repo } = fakeRepo([anu])
    await ensureWeeks(repo, '2026-01-07')
    const weeks = await ensureWeeks(repo, '2026-11-26')
    expect(weeks).toHaveLength(BOARD_PAST_WEEKS + 2)
  })
})

describe('the board', () => {
  it('ticks done tasks, crosses missed ones, and tags this and next week', async () => {
    const { repo, week, clock } = await setup()
    const ca = kind(week, 'current_affairs')
    await registerTaskFile(repo, ca.id, 'anu', { storageKey: `tasks/${ca.id}/anu/a.jpg`, bytes: 10 }, '2026-11-24')
    clock.now = new Date('2026-11-27T06:00:00Z')
    const board = await getStudentBoard(repo, 'anu', '2026-11-27', null)
    expect(board.map((w) => w.tag)).toEqual(['this', 'next'])
    expect(board[0].cards.map((c) => c.mark)).toEqual(['done', 'missed', 'open', 'upcoming'])
    expect(board[0].done).toBe(1)
    expect(board[1].cards.every((c) => c.mark === 'upcoming')).toBe(true)
  })

  it('starts a student’s board at the week they joined', async () => {
    const { repo } = fakeRepo([anu])
    await ensureWeeks(repo, '2026-11-10')
    const board = await getStudentBoard(repo, 'anu', '2026-11-26', '2026-11-25')
    expect(board.map((w) => w.week.startsOn)).toEqual(['2026-11-23', '2026-11-30'])
  })

  it('counts hand-ins for staff', async () => {
    const { repo, week } = await setup()
    const maths = kind(week, 'maths')
    await registerTaskFile(repo, maths.id, 'anu', { storageKey: `tasks/${maths.id}/anu/a.jpg`, bytes: 10 }, '2026-11-24')
    const board = await getStaffBoard(repo, '2026-11-24')
    const thisWeek = board.weeks.find((w) => w.tag === 'this')!
    expect(thisWeek.summaries.find((s) => s.task.kind === 'maths')).toMatchObject({ students: 2, handedIn: 1, toCheck: 1 })
    expect(board.thisWeekByStudent).toEqual({ anu: 1, binu: 0 })
  })
})

describe('papers', () => {
  it('takes an upload into the student’s own folder only', async () => {
    const { repo, week } = await setup()
    const maths = kind(week, 'maths')
    const { folder } = await prepareTaskUpload(repo, maths.id, 'anu', '2026-11-24')
    expect(folder).toBe(`tasks/${maths.id}/anu`)
    await expect(registerTaskFile(repo, maths.id, 'anu', { storageKey: `tasks/${maths.id}/binu/x.jpg`, bytes: 10 }, '2026-11-24')).rejects.toThrow(TaskValidationError)
    const file = await registerTaskFile(repo, maths.id, 'anu', { storageKey: `${folder}/x.jpg`, bytes: 10, filename: 'x.jpg', contentType: 'image/jpeg' }, '2026-11-24')
    await expect(authoriseTaskFile(repo, file.id, { appUserId: 'binu', canManage: false })).rejects.toThrow(TaskNotFoundError)
    await expect(authoriseTaskFile(repo, file.id, { appUserId: 'anu', canManage: false })).resolves.toMatchObject({ id: file.id })
  })

  it('does not take uploads before a paper opens', async () => {
    const { repo, weeks } = await setup()
    const next = weeks.find((w) => w.startsOn === '2026-11-30')!
    await expect(prepareTaskUpload(repo, kind(next, 'maths').id, 'anu', '2026-11-24')).rejects.toThrow(TaskValidationError)
  })

  it('lets the teacher check or ask for a redo, and locks a checked paper', async () => {
    const { repo, week, clock } = await setup()
    const ca = kind(week, 'current_affairs')
    await expect(reviewSubmission(repo, ca.id, { appUserId: 'anu', status: 'checked' }, 't')).rejects.toThrow(TaskValidationError)
    const file = await registerTaskFile(repo, ca.id, 'anu', { storageKey: `tasks/${ca.id}/anu/a.pdf`, bytes: 10 }, '2026-11-24')
    await reviewSubmission(repo, ca.id, { appUserId: 'anu', status: 'redo', remark: 'Answers missing' }, 't')
    const card = async () => (await getStudentBoard(repo, 'anu', '2026-11-25', null))[0].cards[0]
    expect((await card()).progress).toMatchObject({ status: 'redo', review: { remark: 'Answers missing' } })

    clock.now = new Date('2026-11-25T06:00:00Z')
    await registerTaskFile(repo, ca.id, 'anu', { storageKey: `tasks/${ca.id}/anu/b.pdf`, bytes: 10 }, '2026-11-25')
    expect((await card()).progress.status).toBe('submitted')

    await reviewSubmission(repo, ca.id, { appUserId: 'anu', status: 'checked' }, 't')
    await expect(removeMyFile(repo, file.id, 'anu')).rejects.toThrow(TaskValidationError)
    await expect(prepareTaskUpload(repo, ca.id, 'anu', '2026-11-25')).rejects.toThrow(TaskValidationError)
  })
})

describe('weekly exam', () => {
  async function examSetup() {
    const s = await setup()
    const exam = kind(s.week, 'exam')
    await addExamQuestion(s.repo, exam.id, { text: '2 + 2?', options: ['3', '4'], correctIndex: 1 }, TUESDAY)
    await addExamQuestion(s.repo, exam.id, { text: 'Capital of Kerala?', options: ['Kochi', 'Thiruvananthapuram'], correctIndex: 1 }, TUESDAY)
    return { ...s, exam }
  }

  it('opens on its day, times the attempt and marks it once', async () => {
    const { repo, clock, exam } = await examSetup()
    clock.now = new Date('2026-11-28T06:00:00Z')
    expect((await getStudentExam(repo, exam.id, 'anu', clock.now)).state).toBe('upcoming')
    await expect(startTaskExam(repo, exam.id, 'anu', clock.now)).rejects.toThrow(TaskValidationError)

    clock.now = new Date('2026-11-29T06:00:00Z')
    expect((await getStudentExam(repo, exam.id, 'anu', clock.now)).state).toBe('ready')
    await startTaskExam(repo, exam.id, 'anu', clock.now)
    const running = await getStudentExam(repo, exam.id, 'anu', new Date('2026-11-29T06:10:00Z'))
    expect(running).toMatchObject({ state: 'running', secondsLeft: 20 * 60 })
    expect(JSON.stringify(running)).not.toContain('correctIndex')

    const result = await submitTaskExam(repo, exam.id, 'anu', [1, 0], new Date('2026-11-29T06:15:00Z'))
    expect(result).toMatchObject({ correct: 1, wrong: 1, score: 0.67 })
    await expect(submitTaskExam(repo, exam.id, 'anu', [1, 1], clock.now)).rejects.toThrow(TaskConflictError)
    await expect(addExamQuestion(repo, exam.id, { text: 'More?', options: ['a', 'b'], correctIndex: 0 }, TUESDAY)).rejects.toThrow(TaskConflictError)
  })

  it('does not count answers sent long after the time ran out', async () => {
    const { repo, clock, exam } = await examSetup()
    clock.now = new Date('2026-11-29T06:00:00Z')
    await startTaskExam(repo, exam.id, 'binu', clock.now)
    const result = await submitTaskExam(repo, exam.id, 'binu', [1, 1], new Date('2026-11-29T07:00:00Z'))
    expect(result).toMatchObject({ correct: 0, unanswered: 2, score: 0 })
  })

  it('adds questions read from an uploaded paper, only from its own folder and only before anyone sits it', async () => {
    const { repo, clock, exam, week } = await examSetup()
    const read = async (t: { existingTexts: string[]; room: number }) => {
      expect(t.existingTexts).toHaveLength(2)
      return { questions: [{ text: 'Largest district?', options: ['Idukki', 'Palakkad', 'Wayanad', 'Kollam'], correctIndex: 1, explanation: null }], skipped: 0 }
    }
    await expect(importExamQuestions(repo, exam.id, file('elsewhere/p.pdf'), read, TUESDAY)).rejects.toThrow(TaskValidationError)
    await expect(importExamQuestions(repo, kind(week, 'maths').id, file(`${examPaperFolder(kind(week, 'maths').id)}/p.pdf`), read, TUESDAY)).rejects.toThrow(TaskValidationError)
    expect(await importExamQuestions(repo, exam.id, file(`${examPaperFolder(exam.id)}/p.pdf`), read, TUESDAY)).toMatchObject({ added: 1, skipped: 0 })

    clock.now = new Date('2026-11-29T06:00:00Z')
    await startTaskExam(repo, exam.id, 'anu', clock.now)
    await submitTaskExam(repo, exam.id, 'anu', [1, 1, 1], clock.now)
    await expect(importExamQuestions(repo, exam.id, file(`${examPaperFolder(exam.id)}/q.pdf`), async () => ({ questions: [], skipped: 0 }), TUESDAY)).rejects.toThrow(TaskConflictError)
  })

  it('deletes one uploaded paper with its questions and leaves the rest, until someone sits the exam', async () => {
    const { repo, clock, exam } = await examSetup()
    const byHand = (await repo.listQuestions(exam.id)).length
    const upload = (name: string, texts: string[]) =>
      importExamQuestions(repo, exam.id, { storageKey: `${examPaperFolder(exam.id)}/${name}`, filename: name }, async () => ({ questions: texts.map((text) => ({ text, options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: null })), skipped: 0 }), TUESDAY)
    await upload('one.pdf', ['P1', 'P2'])
    await upload('two.pdf', ['P3'])
    const [one, two] = await repo.listPapers(exam.id)

    expect(await deleteExamPaper(repo, exam.id, one.id)).toMatchObject({ name: 'one.pdf', deleted: 2, storageKey: one.storageKey })
    expect((await repo.listQuestions(exam.id)).map((q) => q.text)).toContain('P3')
    expect(await repo.listQuestions(exam.id)).toHaveLength(byHand + 1)
    await expect(deleteExamPaper(repo, exam.id, one.id)).rejects.toThrow(TaskNotFoundError)

    expect(await deleteExamPaper(repo, exam.id, LOOSE_QUESTIONS)).toMatchObject({ deleted: byHand, storageKey: null })
    expect((await repo.listQuestions(exam.id)).map((q) => q.text)).toEqual(['P3'])

    clock.now = new Date('2026-11-29T06:00:00Z')
    await startTaskExam(repo, exam.id, 'anu', clock.now)
    await submitTaskExam(repo, exam.id, 'anu', [0], clock.now)
    await expect(deleteExamPaper(repo, exam.id, two.id)).rejects.toThrow(TaskConflictError)
    await expect(deleteExamPaper(repo, exam.id, LOOSE_QUESTIONS)).rejects.toThrow(TaskConflictError)
  })

  const upload = (repo: TaskRepository, taskId: string, whileReading?: () => Promise<void>) =>
    importExamQuestions(repo, taskId, file(`${examPaperFolder(taskId)}/p.pdf`), async () => {
      await whileReading?.()
      return { questions: [{ text: 'Largest district?', options: ['Idukki', 'Palakkad'], correctIndex: 1, explanation: null }], skipped: 0 }
    }, TUESDAY)

  it('opens the moment its paper is uploaded and closes at the end of Sunday', async () => {
    const { repo, week } = await setup()
    const exam = kind(week, 'exam')
    const tuesday = new Date('2026-11-24T06:00:00Z')
    expect((await getStudentExam(repo, exam.id, 'anu', tuesday)).state).toBe('upcoming')
    await upload(repo, exam.id)
    const at = async (iso: string) => (await getStudentExam(repo, exam.id, 'anu', new Date(iso))).state
    expect(await at('2026-11-24T06:00:00Z')).toBe('ready')
    expect(await at('2026-11-29T18:29:00Z')).toBe('ready') // 11:59 pm on Sunday, IST
    expect(await at('2026-11-29T18:30:00Z')).toBe('missed') // midnight
  })

  it('shuts again when its only paper is deleted', async () => {
    const { repo, week, clock } = await setup()
    const exam = kind(week, 'exam')
    await upload(repo, exam.id)
    await deleteExamPaper(repo, exam.id, (await repo.listPapers(exam.id))[0].id)
    expect((await getStudentExam(repo, exam.id, 'anu', clock.now)).state).toBe('upcoming')
  })

  it('locks the questions once someone has started, even while a second paper is being read', async () => {
    const { repo, week, clock } = await setup()
    const exam = kind(week, 'exam')
    await upload(repo, exam.id)
    await expect(upload(repo, exam.id, () => startTaskExam(repo, exam.id, 'anu', clock.now))).rejects.toThrow(TaskConflictError)
    expect(await repo.listQuestions(exam.id)).toHaveLength(1)
    await expect(deleteExamPaper(repo, exam.id, (await repo.listPapers(exam.id))[0].id)).rejects.toThrow(TaskConflictError)
  })

  it('is missed after its day', async () => {
    const { repo, exam } = await examSetup()
    expect((await getStudentExam(repo, exam.id, 'anu', new Date('2026-11-30T06:00:00Z'))).state).toBe('missed')
  })
})

describe('an exam without questions', () => {
  const q = { text: 'Synonym of rapid?', options: ['fast', 'slow'], correctIndex: 0 }

  it('counts for nothing: no one misses an exam that was never held', async () => {
    const { repo, week } = await setup()
    const board = (await getStudentBoard(repo, 'anu', '2026-11-30', null))[0]
    expect(board.cards.at(-1)).toMatchObject({ mark: 'upcoming', counts: false, progress: { status: 'no_questions' } })
    expect(board.total).toBe(3)
    expect((await getStaffBoard(repo, '2026-11-30')).weeks[0]).toMatchObject({ handedIn: 0, expected: 6, total: 3 })
    expect((await getStudentExam(repo, kind(week, 'exam').id, 'anu', new Date('2026-11-30T06:00:00Z'))).state).toBe('not_ready')
  })

  it('lets a question be corrected until someone starts', async () => {
    const { repo, week } = await setup()
    const exam = kind(week, 'exam')
    const added = await addExamQuestion(repo, exam.id, q, exam.dueOn)
    await updateExamQuestion(repo, exam.id, added.id, { ...q, correctIndex: 1 })
    expect((await repo.listQuestions(exam.id))[0].correctIndex).toBe(1)
    await expect(updateExamQuestion(repo, exam.id, 'nope', q)).rejects.toThrow(/not found/)
    await repo.startExam(exam.id, 'anu')
    await expect(updateExamQuestion(repo, exam.id, added.id, q)).rejects.toThrow(/locked/)
  })

  it('takes no questions after closing, until its closing date is moved', async () => {
    const { repo, week } = await setup()
    const exam = kind(week, 'exam')
    const read = async () => ({ questions: [{ ...q, explanation: null }], skipped: 0 })
    const paper = file(`${examPaperFolder(exam.id)}/p.pdf`)
    await expect(addExamQuestion(repo, exam.id, q, '2026-11-30')).rejects.toThrow(/has closed/)
    await expect(importExamQuestions(repo, exam.id, paper, read, '2026-11-30')).rejects.toThrow(/has closed/)
    await updateTask(repo, exam.id, { opensOn: exam.opensOn, dueOn: '2026-12-01', durationMinutes: 30 })
    expect(await importExamQuestions(repo, exam.id, paper, read, '2026-11-30')).toMatchObject({ added: 1 })
  })
})
