'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

async function errorOf(res: Response): Promise<string> {
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  return body.error ?? 'Something went wrong'
}

/** Manager-only: flips a course between draft and live (PATCH /api/courses/:id). */
export function PublishToggle({ courseId, published }: { courseId: string; published: boolean }) {
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  async function toggle() {
    const res = await fetch(`/api/courses/${courseId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ published: !published }),
    })
    if (res.ok) startTransition(() => router.refresh())
  }

  return (
    <Button
      type="button"
      onClick={toggle}
      disabled={isPending}
      className="bg-[#f2b705] text-[#14153b] hover:bg-[#f2b705]/90"
    >
      {published ? 'Unpublish' : 'Publish'}
    </Button>
  )
}

/** Manager-only: adds a class with study materials and an optional video link. */
export function AddLessonForm({ courseId }: { courseId: string }) {
  const [title, setTitle] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const res = await fetch(`/api/courses/${courseId}/lessons`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title, videoUrl, notes }),
    })
    if (!res.ok) {
      setError(await errorOf(res))
      return
    }
    setTitle('')
    setVideoUrl('')
    setNotes('')
    startTransition(() => router.refresh())
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-2xl border-2 border-dashed p-4">
      <p className="text-sm font-semibold">Add a class</p>
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Class title (e.g. Indian History – Mauryas)" />
      <Input value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="Video link (optional, https://…)" />
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Study materials (optional) — key points, links to PDFs…"
        rows={5}
        className="w-full rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" disabled={isPending || title.trim().length === 0}>
        Add class
      </Button>
    </form>
  )
}

/** Manager-only: creates a mock test; questions are added on its own page. */
export function AddTestForm({ courseId }: { courseId: string }) {
  const [title, setTitle] = useState('')
  const [minutes, setMinutes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const res = await fetch(`/api/courses/${courseId}/tests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title, durationMinutes: minutes }),
    })
    if (!res.ok) {
      setError(await errorOf(res))
      return
    }
    setTitle('')
    setMinutes('')
    startTransition(() => router.refresh())
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-2xl border-2 border-dashed p-4">
      <p className="text-sm font-semibold">Add a mock test</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Test title (e.g. LDC Mock 1)" />
        <Input
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
          inputMode="numeric"
          placeholder="Minutes (optional)"
          className="sm:w-44"
        />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" disabled={isPending || title.trim().length === 0}>
        Add test
      </Button>
    </form>
  )
}
