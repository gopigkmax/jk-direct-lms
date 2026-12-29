import { notFound, redirect } from 'next/navigation'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { monthlyExamRepository } from '@/modules/tasks/infrastructure/prisma-monthly-exam-repository'

/** A month's exam used to be set up here. Old links and notes land on its Manage exam page. */
export default async function UploadMonthPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:manage')) return <NotInYourRole what="uploads" />
  const exam = await monthlyExamRepository.find((await params).id)
  if (!exam) notFound()
  redirect(`/tasks/monthly/manage/${exam.subject}?month=${exam.month}`)
}
