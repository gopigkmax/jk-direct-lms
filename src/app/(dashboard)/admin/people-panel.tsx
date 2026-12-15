'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { startViewingAs } from '@/modules/access/application/view-as-actions'

/** The shape the server sends down — a flattened, serializable view of AppUser. */
export interface PersonRow {
  id: string
  email: string
  name: string | null
  /** The role KEY (references the role table). */
  role: string
  /** Human label for `role`, resolved server-side. */
  roleName: string
  status: 'active' | 'deactivated'
  /** No Clerk identity bound yet — added, not signed in. */
  pending: boolean
}

export interface RoleOption {
  key: string
  name: string
}

/**
 * A native <select> restyled to match <Input>/<Button>: the OS chrome is removed
 * (appearance-none) and we draw our own chevron, so it looks intentional and lines
 * up in a row. Stays a native select — accessible, keyboard-friendly, zero JS.
 */
function RoleSelect({
  containerClassName,
  className,
  children,
  ...props
}: React.ComponentProps<'select'> & { containerClassName?: string }) {
  return (
    <div className={cn('relative', containerClassName)}>
      <select
        className={cn(
          'h-9 w-full appearance-none rounded-md border border-border bg-background pl-3 pr-10 text-sm shadow-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
    </div>
  )
}

async function patchUser(id: string, body: { role?: string; status?: string; name?: string | null; email?: string }) {
  const res = await fetch(`/api/admin/users/${id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const b = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(b.error ?? 'Update failed')
  }
  return (await res.json().catch(() => ({}))) as { warning?: string }
}

/**
 * One person: name and email, role, status, and what you can do. A table row
 * on wide screens, a stacked card on a phone. "Edit" opens their name — and,
 * until they first sign in, their email (to replace a placeholder or fix a
 * typo); after that the email belongs to their sign-in account.
 */
function PersonItem({
  u,
  roles,
  isSelf,
  busy,
  run,
  onViewAs,
}: {
  u: PersonRow
  roles: RoleOption[]
  isSelf: boolean
  busy: boolean
  run: (fn: () => Promise<unknown>) => Promise<void>
  onViewAs: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(u.name ?? '')
  const [email, setEmail] = useState(u.email)
  const cancel = () => {
    setName(u.name ?? '')
    setEmail(u.email)
    setEditing(false)
  }
  return (
    <li className="grid gap-3 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_11rem_5.5rem_17rem] sm:items-center sm:gap-4">
      {editing ? (
        <form
          className="flex flex-col gap-1.5"
          onSubmit={async (e) => {
            e.preventDefault()
            await run(() => patchUser(u.id, { name, ...(u.pending && email !== u.email ? { email } : {}) }))
            setEditing(false)
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label={`Name for ${u.email}`} className="h-9" autoFocus />
          {u.pending ? (
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email they sign in with" className="h-9" />
          ) : (
            <p className="text-xs text-muted-foreground">{u.email} — they’ve signed in, so their email is theirs to change.</p>
          )}
          <div className="flex gap-1.5">
            <Button type="submit" size="sm" disabled={busy || (u.pending && !email.trim())}>Save</Button>
            <Button type="button" size="sm" variant="ghost" onClick={cancel}>Cancel</Button>
          </div>
        </form>
      ) : (
        <div className="min-w-0">
          <div className="truncate font-medium text-foreground">{u.name ?? u.email}</div>
          {u.name && <div className="truncate text-xs text-muted-foreground">{u.email}</div>}
        </div>
      )}

      <div className="flex items-center gap-2 sm:contents">
        {/* Changing your own role is blocked to prevent self-lockout;
            the last-super-admin guard is also enforced server-side. */}
        <RoleSelect
          aria-label={`Role for ${u.email}`}
          containerClassName="min-w-0 flex-1 sm:flex-none"
          value={u.role}
          disabled={busy || isSelf}
          onChange={(e) => run(() => patchUser(u.id, { role: e.target.value }))}
        >
          {/* A user could hold a role no longer in the list (edge); keep it selectable. */}
          {!roles.some((r) => r.key === u.role) && <option value={u.role}>{u.roleName}</option>}
          {roles.map((r) => (
            <option key={r.key} value={r.key}>
              {r.name}
            </option>
          ))}
        </RoleSelect>
        <div className="shrink-0">
          {u.status === 'deactivated' ? (
            <Badge variant="secondary">Deactivated</Badge>
          ) : u.pending ? (
            <Badge variant="secondary" title="Added, hasn’t signed in yet">Pending</Badge>
          ) : (
            <Badge>Active</Badge>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 sm:justify-end">
        {!editing && (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
        {!isSelf && u.status === 'active' && u.role !== 'super_admin' && (
          <Button variant="outline" size="sm" disabled={busy} onClick={onViewAs}>
            View as
          </Button>
        )}
        {u.status === 'deactivated' ? (
          <Button variant="outline" size="sm" disabled={busy} onClick={() => run(() => patchUser(u.id, { status: 'active' }))}>
            Reactivate
          </Button>
        ) : (
          !isSelf && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => run(() => patchUser(u.id, { status: 'deactivated' }))}>
              Deactivate
            </Button>
          )
        )}
      </div>
    </li>
  )
}

export function PeoplePanel({
  initialUsers,
  roles,
  currentEmail,
}: {
  initialUsers: PersonRow[]
  roles: RoleOption[]
  currentEmail: string | null
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const refresh = () => startTransition(() => router.refresh())
  // See the app as this person: their screens, their inbox, their buttons. The
  // band at the top of every page brings you back.
  const viewAs = (id: string) =>
    startTransition(async () => {
      setError(null)
      const res = await startViewingAs({ kind: 'user', id })
      if (!res.ok) return setError(res.error)
      router.push('/dashboard')
      router.refresh()
    })
  const run = async (fn: () => Promise<unknown>) => {
    setError(null)
    try {
      const r = (await fn()) as { warning?: string } | undefined
      if (r?.warning) setError(r.warning)
      refresh()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="space-y-6">
      <AddPersonForm roles={roles} onError={setError} onDone={refresh} />

      {error && <p className="text-sm text-red-600">{error}</p>}

      <Card>
        <CardContent className="p-0">
          <div className="hidden grid-cols-[minmax(0,1fr)_11rem_5.5rem_17rem] gap-4 border-b px-4 py-3 text-sm font-medium text-muted-foreground sm:grid">
            <span>Person</span>
            <span>Role</span>
            <span>Status</span>
            <span className="text-right">Actions</span>
          </div>
          <ul className="divide-y">
            {initialUsers.map((u) => (
              <PersonItem
                key={u.id}
                u={u}
                roles={roles}
                isSelf={!!currentEmail && u.email.toLowerCase() === currentEmail.toLowerCase()}
                busy={isPending}
                run={run}
                onViewAs={() => viewAs(u.id)}
              />
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}

function AddPersonForm({
  roles,
  onError,
  onDone,
}: {
  roles: RoleOption[]
  onError: (msg: string | null) => void
  onDone: () => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  // New people are almost always students; fall back to `member` where no Student role exists.
  const defaultRole = roles.some((r) => r.key === 'student') ? 'student' : 'member'
  const [role, setRole] = useState(defaultRole)
  const [submitting, setSubmitting] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    onError(null)
    setSubmitting(true)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, email, role }),
      })
      if (!res.ok) {
        const b = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(b.error ?? 'Could not add this person')
      }
      const added = (await res.json().catch(() => ({}))) as { warning?: string }
      if (added.warning) onError(added.warning)
      setName('')
      setEmail('')
      setRole(defaultRole)
      onDone()
    } catch (err) {
      onError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Full name"
        aria-label="Name (shown in their greeting)"
        required
        className="sm:w-48"
      />
      <Input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="person@company.com"
        aria-label="Email to add"
        className="sm:flex-1"
      />
      <RoleSelect
        aria-label="Starting role"
        containerClassName="sm:w-44"
        value={role}
        onChange={(e) => setRole(e.target.value)}
      >
        {roles.map((r) => (
          <option key={r.key} value={r.key}>
            {r.name}
          </option>
        ))}
      </RoleSelect>
      <Button type="submit" disabled={submitting || name.trim().length === 0 || email.trim().length === 0}>
        Add user
      </Button>
    </form>
  )
}
