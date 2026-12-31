'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { startViewingAs } from '@/modules/access/application/view-as-actions'

interface PermissionDef {
  key: string
  label: string
  group: string
  description?: string
  /** Keys that come with this one (registry `implies`). */
  implies?: readonly string[]
}
interface PermissionGroup {
  group: string
  permissions: PermissionDef[]
}
export interface RoleRow {
  key: string
  name: string
  description: string | null
  permissionKeys: string[]
  isSystem: boolean
  isSuperAdmin: boolean
  userCount: number
}

function sameSet(a: string[], b: string[]) {
  return a.length === b.length && a.every((x) => b.includes(x))
}

export function RolesPanel({
  initialRoles,
  permissionGroups,
}: {
  initialRoles: RoleRow[]
  permissionGroups: PermissionGroup[]
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()
  const refresh = () => startTransition(() => router.refresh())

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-red-600">{error}</p>}

      <CreateRoleForm
        permissionGroups={permissionGroups}
        onError={setError}
        onDone={refresh}
      />

      <div className="space-y-4">
        {initialRoles.map((role) => (
          <RoleCard
            key={role.key}
            role={role}
            permissionGroups={permissionGroups}
            onError={setError}
            onDone={refresh}
          />
        ))}
      </div>
    </div>
  )
}

function PermissionChecklist({
  permissionGroups,
  selected,
  onToggle,
  disabled,
  idPrefix,
}: {
  permissionGroups: PermissionGroup[]
  selected: string[]
  onToggle: (key: string, on: boolean) => void
  disabled?: boolean
  idPrefix: string
}) {
  if (permissionGroups.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No permissions are defined in code yet. Add them in{' '}
        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
          src/modules/access/permissions.ts
        </code>
        .
      </p>
    )
  }
  // What the ticked keys bring with them ("enter bills" includes "see bills"):
  // shown ticked and locked, naming what it comes with.
  const all = permissionGroups.flatMap((g) => g.permissions)
  const comesWith = new Map<string, string>()
  for (const p of all) {
    if (!selected.includes(p.key)) continue
    for (const k of p.implies ?? []) if (!selected.includes(k) && !comesWith.has(k)) comesWith.set(k, p.label)
  }
  return (
    <div className="space-y-4">
      {permissionGroups.map((g) => (
        <fieldset key={g.group} className="space-y-2">
          <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {g.group}
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {g.permissions.map((p) => {
              const id = `${idPrefix}-${p.key}`
              const via = comesWith.get(p.key)
              return (
                <label
                  key={p.key}
                  htmlFor={id}
                  className="flex items-start gap-2 rounded-md border p-2.5 text-sm has-[:disabled]:opacity-60"
                >
                  <input
                    id={id}
                    type="checkbox"
                    className="mt-0.5 size-4"
                    checked={selected.includes(p.key) || !!via}
                    disabled={disabled || !!via}
                    onChange={(e) => onToggle(p.key, e.target.checked)}
                  />
                  <span>
                    <span className="font-medium">{p.label}</span>
                    {via ? (
                      <span className="block text-xs text-muted-foreground">Comes with “{via}”</span>
                    ) : (
                      p.description && <span className="block text-xs text-muted-foreground">{p.description}</span>
                    )}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
      ))}
    </div>
  )
}

function CreateRoleForm({
  permissionGroups,
  onError,
  onDone,
}: {
  permissionGroups: PermissionGroup[]
  onError: (m: string | null) => void
  onDone: () => void
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)

  const reset = () => {
    setName('')
    setDescription('')
    setSelected([])
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    onError(null)
    setSubmitting(true)
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, description, permissionKeys: selected }),
      })
      if (!res.ok) {
        const b = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(b.error ?? 'Could not create the role')
      }
      reset()
      setOpen(false)
      onDone()
    } catch (err) {
      onError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  if (!open) {
    return (
      <Button onClick={() => setOpen(true)} variant="outline">
        New role
      </Button>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">New role</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="role-name" className="text-sm font-medium">
                Name
              </label>
              <Input
                id="role-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Field Officer"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="role-desc" className="text-sm font-medium">
                Description <span className="text-muted-foreground">(optional)</span>
              </label>
              <Input
                id="role-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What this role is for"
              />
            </div>
          </div>
          <PermissionChecklist
            permissionGroups={permissionGroups}
            selected={selected}
            idPrefix="new"
            onToggle={(key, on) =>
              setSelected((s) => (on ? [...s, key] : s.filter((k) => k !== key)))
            }
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={submitting || name.trim().length === 0}>
              Create role
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                reset()
                setOpen(false)
                onError(null)
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

const ACTION_WORD: Record<string, string> = { view: 'see', 'view-class': 'see the class', practice: 'practise', manage: 'change', approve: 'approve', issue: 'issue', report: 'record', create: 'create' }

/** "BOQs: see, change · Bills & payments: see" — what a role adds up to, ticked plus included keys. */
function roleSummary(groups: PermissionGroup[], keys: string[]): { group: string; words: string }[] {
  const all = groups.flatMap((g) => g.permissions)
  const has = new Set(keys)
  for (const p of all) if (keys.includes(p.key)) for (const k of p.implies ?? []) has.add(k)
  return groups
    .map((g) => ({
      group: g.group,
      words: [...new Set(g.permissions.filter((p) => has.has(p.key)).map((p) => ACTION_WORD[p.key.split(':')[1]] ?? p.key.split(':')[1]))].join(', '),
    }))
    .filter((g) => g.words)
}

function RoleCard({
  role,
  permissionGroups,
  onError,
  onDone,
}: {
  role: RoleRow
  permissionGroups: PermissionGroup[]
  onError: (m: string | null) => void
  onDone: () => void
}) {
  const [name, setName] = useState(role.name)
  const [description, setDescription] = useState(role.description ?? '')
  const [selected, setSelected] = useState<string[]>(role.permissionKeys)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const router = useRouter()
  const summary = roleSummary(permissionGroups, role.permissionKeys)

  const editable = !role.isSuperAdmin // super_admin is locked; other system roles (member) are editable
  const dirty =
    name !== role.name ||
    description !== (role.description ?? '') ||
    !sameSet(selected, role.permissionKeys)

  async function save() {
    onError(null)
    setBusy(true)
    try {
      const res = await fetch(`/api/admin/roles/${role.key}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, description, permissionKeys: selected }),
      })
      if (!res.ok) {
        const b = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(b.error ?? 'Could not save the role')
      }
      onDone()
    } catch (err) {
      onError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // See the app with only this role's permissions — useful before anyone holds it.
  async function preview() {
    onError(null)
    setBusy(true)
    const res = await startViewingAs({ kind: 'role', key: role.key })
    setBusy(false)
    if (!res.ok) return onError(res.error)
    router.push('/dashboard')
    router.refresh()
  }

  async function remove() {
    onError(null)
    setBusy(true)
    try {
      const res = await fetch(`/api/admin/roles/${role.key}`, { method: 'DELETE' })
      if (!res.ok && res.status !== 204) {
        const b = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(b.error ?? 'Could not delete the role')
      }
      onDone()
    } catch (err) {
      onError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            {role.name}
            {role.isSystem && <Badge variant="secondary">Built-in</Badge>}
          </CardTitle>
          <span className="text-xs text-muted-foreground">
            {role.userCount} {role.userCount === 1 ? 'person' : 'people'}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {role.isSuperAdmin ? (
          <p className="text-sm text-muted-foreground">
            Has <span className="font-medium text-foreground">every permission</span>, including
            managing people and roles. This role is built in and can’t be edited or deleted.
          </p>
        ) : !open ? (
          <>
            {role.description && <p className="text-sm text-muted-foreground">{role.description}</p>}
            {summary.length ? (
              <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {summary.map((g) => (
                  <div key={g.group} className="flex gap-2">
                    <dt className="text-muted-foreground">{g.group}</dt>
                    <dd className="font-medium">{g.words}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">Nothing yet — someone with only this role sees nothing in the app.</p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
                Edit permissions
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={preview}>
                See the app as this role
              </Button>
            </div>
          </>
        ) : (
          <>
            {editable && !role.isSystem && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-sm font-medium" htmlFor={`${role.key}-name`}>
                    Name
                  </label>
                  <Input
                    id={`${role.key}-name`}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-sm font-medium" htmlFor={`${role.key}-desc`}>
                    Description
                  </label>
                  <Input
                    id={`${role.key}-desc`}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </div>
            )}
            {role.isSystem && role.description && (
              <p className="text-sm text-muted-foreground">{role.description}</p>
            )}

            <PermissionChecklist
              permissionGroups={permissionGroups}
              selected={selected}
              idPrefix={role.key}
              disabled={busy}
              onToggle={(key, on) =>
                setSelected((s) => (on ? [...s, key] : s.filter((k) => k !== key)))
              }
            />

            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={!dirty || busy} onClick={save}>
                Save changes
              </Button>
              {dirty && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setName(role.name)
                    setDescription(role.description ?? '')
                    setSelected(role.permissionKeys)
                    onError(null)
                  }}
                >
                  Reset
                </Button>
              )}
              {!dirty && (
                <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
                  Close
                </Button>
              )}
              {!role.isSystem && (
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-auto text-red-600 hover:text-red-600"
                  disabled={busy || role.userCount > 0}
                  title={
                    role.userCount > 0
                      ? 'Reassign the people with this role before deleting it'
                      : undefined
                  }
                  onClick={remove}
                >
                  Delete
                </Button>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
