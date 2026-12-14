import Link from 'next/link'
import { ArrowRight, Bell, Megaphone, Palette, Settings2, ShieldCheck, Smartphone, Sparkles, Upload } from 'lucide-react'
import { programmeRepository } from '@/modules/mentorship/infrastructure/prisma-programme-repository'
import { listProgrammes } from '@/modules/mentorship/application/use-cases'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { AppearancePicker } from '@/components/theme/appearance-picker'
import { ModuleHeader, SectionTitle, TONE, card } from '@/components/app-shell/module-ui'
import type { ModuleTone } from '@/components/app-shell/modules'
import { cn } from '@/lib/utils'

interface Item {
  href: string
  icon: typeof Smartphone
  t: string
  d: string
  /** The colour of the module the setting belongs to. */
  tone: ModuleTone
}

/**
 * Settings: the app's control panel. Everything the director sets up lives here — people and roles,
 * Home's updates, previous year papers, Smart Topics sessions — each tile in the colour of the module
 * it changes. Everyone admitted can open it; students see only their own app settings (theme, notifications).
 */
export default async function SettingsPage() {
  const session = await getAccessSession()
  if (!session) return <NotInYourRole what="Settings" />
  const content: Item[] = [
    ...(sessionCan(session, 'task:manage') ? [{ href: '/settings/uploads', icon: Upload, t: 'Uploads', d: 'Current affairs notes, the monthly exam and its questions.', tone: 'blue' as const }] : []),
    ...(sessionCan(session, 'update:manage') ? [{ href: '/updates', icon: Megaphone, t: 'Updates', d: 'PSC news, current affairs and exam dates on Home.', tone: 'ink' as const }] : []),
  ]
  const app: Item[] = [
    { href: '/install', icon: Smartphone, t: 'App & notifications', d: 'Add JK Direct to your home screen and turn on reminders.', tone: 'slate' },
    ...(session.isSuperAdmin ? [{ href: '/admin', icon: ShieldCheck, t: 'People & roles', d: 'Invite students, create roles, choose what each can see.', tone: 'blue' as const }] : []),
  ]
  // Smart Topics sessions are set up here, not on the Smart Topics board.
  const programmes = sessionCan(session, 'smart-topic:manage') ? await listProgrammes(programmeRepository, { canManage: true }) : []

  return (
    <div>
      <ModuleHeader href="/settings" title="Settings" />
      {/* Shared notes here are about setting the app up, so only staff who manage content see them. */}
      <AgentNotes place="settings" label="Settings" permission="update:manage" />
      <div className="space-y-6">
        {programmes.length > 0 && (
          <section>
            <SectionTitle title="Smart Topics" right={`${programmes.length} ${programmes.length === 1 ? 'session' : 'sessions'}`} />
            <ul className="grid gap-3 md:grid-cols-2">
              {programmes.map((p) => (
                <li key={p.id} className={cn(card, 'p-4')}>
                  <span className="flex items-center gap-3">
                    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', TONE.gold.tile)}>
                      <Sparkles className="size-5" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold">{p.title}</span>
                      <span className="block text-xs font-semibold text-muted-foreground">
                        {p.students} {p.students === 1 ? 'student' : 'students'} · {p.daysFilled} of 90 days ready{!p.published && ' · draft'}
                      </span>
                    </span>
                  </span>
                  <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-[#EEF0F5]">
                    <span className="block h-full rounded-full bg-[#f2b705]" style={{ width: `${Math.round((p.daysFilled / 90) * 100)}%` }} />
                  </span>
                  <span className="mt-3 grid grid-cols-2 gap-2">
                    <Link href={`/smart-topics/${p.id}/configure`} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#EEF0F8] text-sm font-bold transition hover:bg-[#E3E6F2]">
                      <Settings2 className="size-4" aria-hidden /> Configure
                    </Link>
                    <Link href={`/smart-topics/${p.id}/configure?tab=notes`} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-night text-sm font-bold text-on-night transition hover:opacity-90">
                      <Upload className="size-4" aria-hidden /> Upload notes
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <SectionTitle title="Appearance" right="On this device" />
          <AppearancePicker />
        </section>

        {content.length > 0 && <Group title="Content" items={content} />}
        <Group title="App" items={app} />

        <section className="max-sm:hidden">
          <SectionTitle title="Coming soon" />
          <ul className="grid gap-3 sm:grid-cols-2">
            {[
              { icon: Bell, t: 'Study reminders', d: 'A nudge when today’s topic is waiting.' },
              { icon: Palette, t: 'Language', d: 'English / മലയാളം.' },
            ].map((i) => (
              <li key={i.t} className={cn(card, 'flex items-center gap-3 p-4 opacity-60')}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF0F5]">
                  <i.icon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block text-sm font-bold">{i.t}</span>
                  <span className="block text-xs text-muted-foreground">{i.d}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}

function Group({ title, items }: { title: string; items: Item[] }) {
  return (
    <section>
      <SectionTitle title={title} />
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className={cn(card, 'group flex h-full items-center gap-3.5 p-4 transition hover:-translate-y-0.5')}>
              <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', TONE[i.tone].tile)}>
                <i.icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold">{i.t}</span>
                <span className="block text-xs text-muted-foreground">{i.d}</span>
              </span>
              <ArrowRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
