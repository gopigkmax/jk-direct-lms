'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/**
 * Minimal client form that writes through the API route handler (POST
 * /api/example), then refreshes the Server Component list. A real app would
 * likely reach for a form library + optimistic UI; this stays dependency-light
 * on purpose.
 */
export function CreateRecordForm({ canCreate }: { canCreate: boolean }) {
  const [title, setTitle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  if (!canCreate) {
    return (
      <p className="rounded-md border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
        Your role doesn’t include permission to add records. Ask a super admin to grant
        the “Create records” permission to your role.
      </p>
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const res = await fetch('/api/example', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title }),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      setError(body.error ?? 'Something went wrong')
      return
    }
    setTitle('')
    startTransition(() => router.refresh())
  }

  return (
    <form onSubmit={submit} className="flex items-start gap-2">
      <div className="flex-1">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="New record title"
        />
        {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
      </div>
      <Button type="submit" disabled={isPending || title.trim().length === 0}>
        Add
      </Button>
    </form>
  )
}
