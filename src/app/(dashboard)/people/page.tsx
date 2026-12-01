import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { PageHeader, ProgressBar, SampleNote } from '@/components/app-shell/page-header'

const students = [
  { n: 'Anjali Menon', c: 'LDC 2026', tasks: 90, avg: 78 },
  { n: 'Arjun K', c: 'LGS 2026', tasks: 65, avg: 61 },
  { n: 'Seena Thomas', c: 'LDC 2026', tasks: 40, avg: 55 },
  { n: 'Rahul Nair', c: 'University Assistant', tasks: 100, avg: 82 },
]

export default async function PeoplePage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'people:view')) return <NotInYourRole what="students" />
  return (
    <div>
      <PageHeader href="/people" title="Students" highlight="Students" malayalam="വിദ്യാർത്ഥികൾ" />
      <AgentNotes place="people" label="People" permission="people:view" />
      <SampleNote />
      <ul className="grid gap-4 sm:grid-cols-2">
        {students.map((s) => (
          <li key={s.n} className="sticker-flat p-4">
            <div className="flex items-center gap-3">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#14153b] font-semibold text-[#f2b705]" aria-hidden>
                {s.n[0]}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{s.n}</p>
                <p className="text-xs text-[#2757b8]">{s.c}</p>
              </div>
              <p className="ml-auto text-right text-xs text-muted-foreground">
                Mock avg
                <span className="block text-lg font-bold text-foreground">{s.avg}%</span>
              </p>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">Weekly tasks completed · {s.tasks}%</p>
            <ProgressBar value={s.tasks} className="mt-1.5" />
          </li>
        ))}
      </ul>
    </div>
  )
}
