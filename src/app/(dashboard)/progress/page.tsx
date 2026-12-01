import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { PageHeader, ProgressBar, SampleNote, StickerCard } from '@/components/app-shell/page-header'

const scores = [52, 58, 55, 63, 66, 61, 70, 74] // last 8 mock exams
const subjects = [
  { n: 'General Knowledge', v: 74 },
  { n: 'Mathematics', v: 58 },
  { n: 'English', v: 66 },
  { n: 'Kerala History', v: 49 },
]

export default async function ProgressPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'progress:view')) return <NotInYourRole what="progress" />
  return (
    <div>
      <PageHeader href="/progress" title="Your Progress" highlight="Progress" malayalam="നിങ്ങളുടെ പുരോഗതി" />
      <AgentNotes place="progress" label="Progress" permission="progress:view" />
      <SampleNote />

      <div className="grid gap-5 lg:grid-cols-5">
        <StickerCard className="lg:col-span-3">
          <h2 className="text-lg font-bold tracking-tight">
            Mock exam <span className="serif-i">scores</span>
          </h2>
          <p className="text-xs text-muted-foreground">Last 8 exams, percent</p>
          <div className="mt-5 flex h-44 items-end gap-2 sm:gap-3" role="img" aria-label="Bar chart of the last 8 mock exam scores">
            {scores.map((s, i) => (
              <div key={i} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] font-semibold">{s}</span>
                <div
                  className={`w-full rounded-t-lg border-[1.5px] border-[#14153b] ${i === scores.length - 1 ? 'bg-[#f2b705]' : 'bg-[#14153b]'}`}
                  style={{ height: `${s * 1.6}px` }}
                />
              </div>
            ))}
          </div>
        </StickerCard>

        <section className="sticker-flat p-5 lg:col-span-2">
          <h2 className="text-lg font-bold tracking-tight">
            By <span className="serif-i">subject</span>
          </h2>
          <ul className="mt-4 space-y-4">
            {subjects.map((s) => (
              <li key={s.n}>
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{s.n}</span>
                  <span className="text-muted-foreground">{s.v}%</span>
                </div>
                <ProgressBar value={s.v} className="mt-1.5" />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
