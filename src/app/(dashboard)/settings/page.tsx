import Link from 'next/link'
import { Bell, Palette, ShieldCheck, Smartphone } from 'lucide-react'
import { getAccessSession, sessionCan } from '@/modules/access/session'
import { AgentNotes } from '@/components/intel/agent-notes'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { PageHeader } from '@/components/app-shell/page-header'

export default async function SettingsPage() {
  const session = await getAccessSession()
  if (!session || !sessionCan(session, 'settings:view')) return <NotInYourRole what="settings" />
  const items = [
    { href: '/install', icon: Smartphone, t: 'App & notifications', d: 'Add JK Direct to your home screen and turn on reminders.' },
    ...(session.isSuperAdmin
      ? [{ href: '/admin', icon: ShieldCheck, t: 'People & roles', d: 'Invite students, create roles, choose what each can see.' }]
      : []),
  ]
  return (
    <div>
      <PageHeader href="/settings" title="Settings" highlight="Settings" malayalam="ക്രമീകരണങ്ങൾ" />
      <AgentNotes place="settings" label="Settings" permission="settings:view" />
      <ul className="grid gap-4 sm:grid-cols-2">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="sticker-flat flex h-full items-start gap-4 p-5 transition-colors hover:bg-[#fff1bf]">
              <i.icon className="mt-0.5 size-5 shrink-0 text-[#2757b8]" aria-hidden />
              <span>
                <span className="block text-sm font-semibold">{i.t}</span>
                <span className="block text-xs text-muted-foreground">{i.d}</span>
              </span>
            </Link>
          </li>
        ))}
        <li className="sticker-flat flex items-start gap-4 p-5 opacity-60">
          <Bell className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>
            <span className="block text-sm font-semibold">Study reminders</span>
            <span className="block text-xs text-muted-foreground">Coming soon.</span>
          </span>
        </li>
        <li className="sticker-flat flex items-start gap-4 p-5 opacity-60">
          <Palette className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>
            <span className="block text-sm font-semibold">Language</span>
            <span className="block text-xs text-muted-foreground">English / മലയാളം. Coming soon.</span>
          </span>
        </li>
      </ul>
    </div>
  )
}
