'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'

// Sub-navigation for the admin surfaces. All are super-admin-only (the pages
// and their APIs guard server-side); this is just wayfinding.
const tabs = [
  { href: '/admin', label: 'People' },
  { href: '/admin/roles', label: 'Roles' },
  { href: '/admin/activity', label: 'Activity' },
]

export function AdminNav() {
  const pathname = usePathname()
  return (
    <nav className="flex gap-1 border-b">
      {tabs.map((tab) => {
        const active = pathname === tab.href
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors',
              active
                ? 'border-foreground text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
