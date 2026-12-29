import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { ModuleHeader, card } from '@/components/app-shell/module-ui'
import { KindIcon } from '@/components/tasks/task-bits'
import { EXAM_SUBJECTS, SUBJECT_NAME } from '@/modules/tasks/domain/monthly-exam'
import { cn } from '@/lib/utils'

/** Settings → Uploads: the way to each subject's monthly exam and its notes. */
export default async function UploadsPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'task:manage')) return <NotInYourRole what="uploads" />
  return (
    <div>
      <ModuleHeader href="/settings" title="Uploads" back={{ href: '/settings', label: 'Settings' }} />
      <AgentNotes place="uploads" label="Uploads" permission="task:manage" />
      <ul className="grid gap-3 sm:grid-cols-3">
        {EXAM_SUBJECTS.map((s) => (
          <li key={s}>
            <Link href={`/tasks/monthly/manage/${s}`} className={cn(card, 'group flex items-center gap-3.5 p-4 transition hover:-translate-y-0.5')}>
              <KindIcon kind={s} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{SUBJECT_NAME[s]}</span>
                <span className="block text-xs text-muted-foreground">Monthly exam and notes</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
