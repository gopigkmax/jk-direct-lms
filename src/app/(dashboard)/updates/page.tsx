import { ModuleHeader } from '@/components/app-shell/module-ui'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { Window } from '@/components/tasks/task-bits'
import { ExamDateForm, NewsForm, RemoveButton } from '@/components/home/update-forms'
import { updatesRepository } from '@/modules/updates/infrastructure/prisma-updates-repository'
import { getHomeUpdates } from '@/modules/updates/application/use-cases'
import { getReview } from '@/modules/updates/application/gather'
import { gatherRepository } from '@/modules/updates/infrastructure/prisma-gather-repository'
import { NewsReview } from '@/components/home/news-review'
import { age, daysUntil } from '@/modules/updates/domain/updates'
import { dateInIst, shortDate } from '@/modules/tasks/domain/task'

/** Staff: what everyone sees in the home screen's news boxes and the exam countdown. */
export default async function UpdatesPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'update:manage')) return <NotInYourRole what="home-screen updates" />
  const today = dateInIst(new Date())
  const now = new Date()
  const [{ psc, affairs, exams }, review] = await Promise.all([getHomeUpdates(updatesRepository, today), getReview(gatherRepository)])

  return (
    <div className="space-y-5">
      <ModuleHeader href="/settings" eyebrow="Settings · Home" title="Updates" back={{ href: '/settings', label: 'Settings' }} />
      <AgentNotes place="updates" label="Updates" permission="update:manage" />
      <Window title="Live feeds" right={review.pending.length || undefined}>
        <NewsReview
          drafts={review.pending.map((d) => ({ id: d.id, kind: d.kind, category: d.category, title: d.title, summary: d.summary, link: d.link, source: d.source, at: d.publishedAt.toISOString() }))}
          sources={review.sources.map((s) => ({ id: s.id, name: s.name, checkedAt: s.checkedAt?.toISOString() ?? null, error: s.error }))}
        />
      </Window>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Window title="Post news">
            <NewsForm />
          </Window>
          <Window title="Exam calendar" right={exams.length}>
            <ExamDateForm today={today} />
            {exams.length > 0 && (
              <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
                {exams.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="w-14 shrink-0 text-center">
                      <span className="block text-lg leading-none font-bold">{daysUntil(today, e.examOn)}</span>
                      <span className="text-[11px] font-semibold text-muted-foreground uppercase">days</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {e.title}
                        {e.place && <span className="font-normal text-muted-foreground"> · {e.place}</span>}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {shortDate(e.examOn)}
                        {e.note && ` · ${e.note}`}
                      </span>
                    </span>
                    <RemoveButton url={`/api/updates/exams/${e.id}`} what={e.title} />
                  </li>
                ))}
              </ul>
            )}
          </Window>
        </div>
        <div className="space-y-5">
          {([
            ['PSC news', psc, true],
            ['Current affairs', affairs, false],
          ] as const).map(([title, items, ml]) => (
            <Window key={title} title={title} right={items.length} bodyClassName="p-0 sm:p-0">
              {items.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground sm:px-5">Nothing posted yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {items.map((n) => (
                    <li key={n.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                      <span className="min-w-0 flex-1">
                        <span className={`block text-sm font-semibold ${ml ? 'ml' : ''}`}>{n.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {n.category} · {age(n.publishedAt, now)}
                        </span>
                      </span>
                      <RemoveButton url={`/api/updates/news/${n.id}`} what={n.title} />
                    </li>
                  ))}
                </ul>
              )}
            </Window>
          ))}
        </div>
      </div>
    </div>
  )
}
