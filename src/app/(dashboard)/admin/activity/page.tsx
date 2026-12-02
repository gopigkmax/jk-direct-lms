import { redirect } from 'next/navigation'
import { ModuleHeader } from '@/components/app-shell/module-ui'
import { requireSuperAdmin, ForbiddenError } from '@/modules/access/session'
import { accessUserRepository } from '@/modules/access/infrastructure/prisma-access-user-repository'
import { listUsers } from '@/modules/access/application/use-cases'
import { recentActivity } from '@/modules/activity/application/use-cases'
import { activityRepository } from '@/modules/activity/infrastructure/prisma-activity-repository'
import { LocalTime } from '@/components/local-time'
import { AdminNav } from '../admin-nav'

/**
 * The audit trail (src/modules/activity): the newest entries across the app —
 * who did what, when. Super-admin only. Features add lines by calling
 * `recordActivity` after an action succeeds; nothing here needs to change.
 */
export default async function ActivityPage() {
  try {
    await requireSuperAdmin()
  } catch (err) {
    if (err instanceof ForbiddenError) redirect('/dashboard')
    throw err
  }

  const [entries, users] = await Promise.all([
    recentActivity(activityRepository, 200),
    listUsers(accessUserRepository),
  ])
  const who = new Map(users.map((u) => [u.id, u.name ?? u.email]))

  return (
    <div className="space-y-6">
      <ModuleHeader href="/settings" eyebrow="Configure · Access" title="People &amp; roles" back={{ href: '/settings', label: 'Configure' }} />
      <p className="-mt-3 text-sm text-muted-foreground">The latest changes across the app, newest first.</p>

      <AdminNav />

      {entries.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Nothing recorded yet.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border bg-background">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4">
              <LocalTime
                value={e.createdAt.toISOString()}
                className="shrink-0 text-xs tabular-nums text-muted-foreground sm:w-40"
              />
              <div className="min-w-0 flex-1 text-sm">
                <span className="font-medium">
                  {e.actorId ? (who.get(e.actorId) ?? 'Unknown person') : 'System'}
                </span>{' '}
                {/* A super admin viewing the app as someone: "Arjun, as Seena". */}
                {e.asUserId && (
                  <span className="mr-1 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                    as {who.get(e.asUserId) ?? 'someone'}
                  </span>
                )}
                <span className="text-muted-foreground">{e.summary ?? e.action}</span>
              </div>
              <code className="shrink-0 text-xs text-muted-foreground">{e.action}</code>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
