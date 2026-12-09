import 'server-only'
import { todayInAppZone } from '@/modules/mentorship/domain/schedule'
import { sessionCan, type AccessSession } from '@/modules/access/session'
import type { CompanionDeps, CompanionPerson } from '../application/use-cases'
import { CompanionValidationError, type CompanionMessageEntity } from '../domain/companion'
import { aiResponder } from './ai-responder'
import { companionRepository } from './prisma-companion-repository'
import { studyFacts } from './study-facts'

export const companionDeps = (): CompanionDeps => ({
  repo: companionRepository,
  facts: studyFacts,
  responder: aiResponder,
  now: () => new Date(),
  today: () => todayInAppZone(),
})

/**
 * Whose companion this is: the person the session resolves to (a super admin viewing as someone talks
 * to theirs). Seeing the class's progress makes it their assistant; otherwise it coaches them.
 */
export function companionPerson(session: AccessSession): CompanionPerson {
  if (!session.user) throw new CompanionValidationError('Mithra needs a JK DIRECT account to talk to.')
  return {
    appUserId: session.user.id,
    name: session.user.name?.trim() || '',
    mode: sessionCan(session, 'progress:view-class') ? 'assistant' : 'coach',
  }
}

/** A message as the chat window gets it. */
export const toDto = (m: CompanionMessageEntity) => ({
  id: m.id,
  author: m.author,
  kind: m.kind,
  body: m.body,
  data: m.data,
  createdAt: m.createdAt.toISOString(),
})
