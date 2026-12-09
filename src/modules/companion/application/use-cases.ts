import {
  ACTION_LABEL,
  DAILY_AI_LIMIT,
  HISTORY_FOR_AI,
  CompanionLimitConflictError,
  assistantSystemPrompt,
  actionsFor,
  behindText,
  briefingText,
  cleanMessage,
  coachSystemPrompt,
  conversationText,
  daysAway,
  firstName,
  helloText,
  needsWelcomeBack,
  pickQuiz,
  topText,
  weakAreasText,
  welcomeBackText,
  type CompanionAction,
  type CompanionMessageEntity,
  type CompanionMode,
} from '../domain/companion'
import type { LlmFile } from '@/modules/ai/domain/files'
import type { CompanionRepository, CompanionResponder, StudyFacts } from './ports'

/**
 * Mithra's use-cases. The person is whoever the session resolves to (a super admin "viewing as"
 * someone talks to THEIR companion, so the test is real).
 */

export interface CompanionPerson {
  appUserId: string
  name: string
  mode: CompanionMode
}

export interface CompanionDeps {
  repo: CompanionRepository
  facts: StudyFacts
  responder: CompanionResponder
  now: () => Date
  today: () => string
  random?: () => number
}

/** How many messages the window loads. */
const PAGE = 60

/** Midnight IST of `today` (YYYY-MM-DD), as an instant. */
export function startOfIstDay(today: string): Date {
  return new Date(`${today}T00:00:00+05:30`)
}

export interface ChatState {
  messages: CompanionMessageEntity[]
  aiLeft: number
}

/**
 * The chat as the window opens it. The first time each day (IST) Mithra says hello with the option
 * buttons; staff also get the class's day at a glance. A student back after days away gets the one
 * "welcome back" instead of the hello. All written here, with no AI.
 */
export async function openChat(deps: CompanionDeps, person: CompanionPerson): Promise<ChatState> {
  const id = person.appUserId
  const now = deps.now()
  const dayStart = startOfIstDay(deps.today())
  const [lastHello, lastWelcomeAt] = await Promise.all([deps.repo.lastOfKind(id, 'hello'), deps.repo.lastOfKind(id, 'welcome')])
  // The welcome back stands in for that day's hello.
  let greeted = (!!lastHello && lastHello >= dayStart) || (!!lastWelcomeAt && lastWelcomeAt >= dayStart)
  if (person.mode === 'coach' && !greeted) {
    const lastStudyAt = await deps.facts.lastStudyAt(id)
    if (lastStudyAt && needsWelcomeBack({ lastStudyAt, lastWelcomeAt, now })) {
      await deps.repo.add({ appUserId: id, author: 'mithra', kind: 'welcome', body: welcomeBackText(firstName(person.name), daysAway(lastStudyAt, now)) })
      greeted = true
    }
  }
  if (!greeted) await sayHello(deps, person)
  const [messages, aiLeft] = await Promise.all([deps.repo.listRecent(person.appUserId, PAGE), aiRepliesLeft(deps, person)])
  return { messages, aiLeft }
}

async function sayHello(deps: CompanionDeps, person: CompanionPerson) {
  const id = person.appUserId
  const actions = actionsFor(person.mode)
  if (person.mode === 'coach') {
    const vibe = await deps.facts.vibe(id, deps.today())
    const hello = helloText('coach', firstName(person.name), deps.now(), deps.random, vibe)
    await deps.repo.add({ appUserId: id, author: 'mithra', kind: 'hello', body: hello, data: { actions } })
    return
  }
  const hello = helloText('assistant', firstName(person.name), deps.now(), deps.random)
  await deps.repo.add({ appUserId: id, author: 'mithra', kind: 'hello', body: hello })
  const briefing = await deps.facts.briefing(deps.today())
  await deps.repo.add({ appUserId: id, author: 'mithra', kind: 'briefing', body: briefingText(briefing), data: { briefing, actions } })
}

async function aiRepliesLeft(deps: CompanionDeps, person: CompanionPerson): Promise<number> {
  const used = await deps.repo.countAiSince(person.appUserId, startOfIstDay(deps.today()))
  return Math.max(0, DAILY_AI_LIMIT[person.mode] - used)
}

/**
 * A typed message, maybe with a photo or PDF: the AI answers, within the day's limit. Returns the two
 * new messages. The file is read once and not kept; the message notes its name.
 */
export async function sendMessage(deps: CompanionDeps, person: CompanionPerson, raw: unknown, file?: LlmFile): Promise<{ added: CompanionMessageEntity[]; aiLeft: number }> {
  const text = cleanMessage(raw, !!file)
  const today = deps.today()
  const since = startOfIstDay(today)
  const used = await deps.repo.countAiSince(person.appUserId, since)
  const limit = DAILY_AI_LIMIT[person.mode]
  if (used >= limit) throw new CompanionLimitConflictError(limit)

  const firstReplyToday = used === 0
  const [history, system] = await Promise.all([
    deps.repo.listRecent(person.appUserId, HISTORY_FOR_AI),
    person.mode === 'coach'
      ? deps.facts.coachContext(person.appUserId, person.name, today).then((c) => coachSystemPrompt(c, firstReplyToday))
      : deps.facts.assistantContext(person.name, today).then((c) => assistantSystemPrompt(c)),
  ])
  const chat = history.filter((m) => m.kind === 'text' || m.kind === 'welcome' || m.kind === 'hello' || m.kind === 'briefing').map((m) => ({ author: m.author, body: m.body }))

  // Ask first, then save both: a failed call (AI down, not configured) leaves no half-conversation.
  const answer = (await deps.responder.reply({ system, user: conversationText(chat, text), files: file ? [file] : undefined }, person.appUserId)).trim()
  const mine = await deps.repo.add({
    appUserId: person.appUserId,
    author: 'me',
    kind: 'text',
    body: text,
    data: file ? { attachment: { name: file.fileName, image: file.contentType.startsWith('image/') } } : undefined,
  })
  const reply = await deps.repo.add({
    appUserId: person.appUserId,
    author: 'mithra',
    kind: 'text',
    body: answer || 'Sorry, I lost my words there — could you ask that again?',
    usedAi: true,
  })
  return { added: [mine, reply], aiLeft: Math.max(0, limit - used - 1) }
}

/** A quick button: answered from the app's own data, with no AI and no limit. */
export async function runAction(deps: CompanionDeps, person: CompanionPerson, action: CompanionAction): Promise<{ added: CompanionMessageEntity[] }> {
  const today = deps.today()
  const id = person.appUserId
  const mine = {
    appUserId: id,
    author: 'me' as const,
    kind: 'text' as const,
    body: ACTION_LABEL[action],
  }

  switch (action) {
    case 'today': {
      const topic = await deps.facts.todayTopic(id, today)
      const body = topic
        ? topic.done
          ? `Day ${topic.dayNumber} — ${topic.title}. You've already finished it today. Nice work!`
          : `Day ${topic.dayNumber} — ${topic.title}. About 20 minutes: read the notes, tick the key facts, then the quick check.`
        : "You're not in a Smart Topics programme yet, or today's topic isn't ready. Ask the office if you think you should be."
      return save(deps, mine, {
        appUserId: id,
        author: 'mithra',
        kind: 'today',
        body,
        data: topic,
      })
    }
    case 'weak': {
      const weak = await deps.facts.weakAreas(id, today)
      return save(deps, mine, {
        appUserId: id,
        author: 'mithra',
        kind: 'weak',
        body: weakAreasText(weak),
        data: weak,
      })
    }
    case 'quiz': {
      const { pool, weakDays } = await deps.facts.quizPool(id, today)
      const quiz = pickQuiz(pool, weakDays, deps.random)
      const body = quiz.questions.length
        ? `Here are ${quiz.questions.length} questions${weakDays.length ? ', starting with your weaker topics' : ''}. Tap an answer.`
        : 'No questions are ready for your topics yet. Check back after a few days of Smart Topics.'
      return save(deps, mine, {
        appUserId: id,
        author: 'mithra',
        kind: 'quiz',
        body,
        data: quiz.questions.length ? quiz : null,
      })
    }
    case 'behind': {
      const card = await deps.facts.behind(today)
      const body = card ? behindText(card) : 'There is no Smart Topics class running yet.'
      return save(deps, mine, {
        appUserId: id,
        author: 'mithra',
        kind: 'behind',
        body,
        data: card,
      })
    }
    case 'top': {
      const card = await deps.facts.top(today)
      return save(deps, mine, { appUserId: id, author: 'mithra', kind: 'top', body: topText(card), data: card })
    }
  }
}

async function save(deps: CompanionDeps, ...messages: Parameters<CompanionRepository['add']>[0][]) {
  const added: CompanionMessageEntity[] = []
  for (const m of messages) added.push(await deps.repo.add(m))
  return { added }
}
