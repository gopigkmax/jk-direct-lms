import { redirect } from 'next/navigation'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'

/** Days are edited on Configure's notes desk now; old links land on the same day there. */
export default async function EditDayPage({ params }: { params: Promise<{ id: string; n: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'smart-topic:manage')) return <NotInYourRole what="managing Smart Topics" />
  const { id, n } = await params
  redirect(`/smart-topics/${id}/configure?tab=notes&day=${encodeURIComponent(n)}`)
}
