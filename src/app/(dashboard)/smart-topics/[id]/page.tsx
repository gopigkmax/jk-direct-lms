import { redirect } from 'next/navigation'
import { getAccessSession, sessionCan } from '@/modules/access/session'

/**
 * There is no separate "programme" screen any more: the Smart Topics home holds everything (today's day and
 * the 90-day sheet). This address only exists so old links still work. Students go to the home screen; a
 * director goes to the home screen for this programme.
 */
export default async function ProgrammeRedirect({ params }: { params: Promise<{ id: string }> }) {
  const session = await getAccessSession()
  const { id } = await params
  if (session && sessionCan(session, 'smart-topic:manage')) redirect(`/smart-topics?p=${id}`)
  redirect('/smart-topics')
}
