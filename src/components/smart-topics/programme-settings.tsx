'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Trash2, X } from 'lucide-react'

const field = 'w-full rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 py-2.5 text-sm outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30'

async function call(url: string, method: string, body?: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  if (res.ok) return { ok: true }
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  return { ok: false, error: data.error ?? 'Something went wrong' }
}

/**
 * Settings for one programme: edit its details, or delete it. Delete asks for the programme's
 * exact name, and says what will go with it, so it can't be done by accident.
 */
export function ProgrammeSettings({
  programmeId,
  initial,
  counts,
}: {
  programmeId: string
  initial: { title: string; targetExam: string; description: string }
  counts: { students: number; days: number }
}) {
  const [v, setV] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const router = useRouter()

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setSaved(false)
    const r = await call(`/api/smart-topics/programmes/${programmeId}`, 'PATCH', v)
    setSaving(false)
    if (!r.ok) return setError(r.error)
    setSaved(true)
    router.refresh()
  }

  async function remove() {
    setDeleting(true)
    setDeleteError(null)
    const r = await call(`/api/smart-topics/programmes/${programmeId}`, 'DELETE', { confirmTitle: typed })
    setDeleting(false)
    if (!r.ok) return setDeleteError(r.error)
    router.push('/smart-topics')
    router.refresh()
  }

  const matches = typed.trim().toLowerCase() === initial.title.trim().toLowerCase()

  return (
    <section>
      <h2 className="mb-3 text-lg font-bold tracking-tight">
        Programme <span className="serif-i">settings</span>
      </h2>

      <form onSubmit={save} className="sticker-flat space-y-3 p-5">
        <div>
          <label htmlFor="p-title" className="mb-1 block text-sm font-semibold">Name</label>
          <input id="p-title" className={field} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
        </div>
        <div>
          <label htmlFor="p-exam" className="mb-1 block text-sm font-semibold">Target PSC exam <span className="font-normal text-muted-foreground">(optional)</span></label>
          <input id="p-exam" className={field} value={v.targetExam} onChange={(e) => setV({ ...v, targetExam: e.target.value })} />
        </div>
        <div>
          <label htmlFor="p-desc" className="mb-1 block text-sm font-semibold">Description <span className="font-normal text-muted-foreground">(optional)</span></label>
          <textarea id="p-desc" className={`${field} min-h-20`} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {saved && <p role="status" className="text-sm font-medium text-[#2757b8]">Saved</p>}
        <button type="submit" disabled={saving || !v.title.trim()} className="pill-btn disabled:opacity-60">
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </form>

      <div className="mt-4 rounded-[1.1rem] border-[1.5px] border-red-300 bg-red-50 p-5">
        <h3 className="text-sm font-bold text-red-900">Delete this programme</h3>
        <p className="mt-1 text-sm text-red-900/80">
          This removes all {counts.days} days with their notes, every exam and result, and the {counts.students} {counts.students === 1 ? 'student' : 'students'} on it. It can&apos;t be undone. To just hide it from students, use Unpublish above.
        </p>
        {!confirming ? (
          <button type="button" onClick={() => setConfirming(true)} className="mt-3 inline-flex h-10 items-center gap-2 rounded-full border-[1.5px] border-red-700 px-4 text-sm font-semibold text-red-800 hover:bg-red-100">
            <Trash2 className="size-4" aria-hidden /> Delete programme…
          </button>
        ) : (
          <div className="mt-3 space-y-3">
            <label htmlFor="confirm-name" className="block text-sm font-semibold text-red-900">
              Type <span className="rounded bg-surface px-1.5 py-0.5 font-bold">{initial.title}</span> to confirm
            </label>
            <input id="confirm-name" className={field} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
            {deleteError && <p role="alert" className="text-sm text-red-700">{deleteError}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={remove} disabled={!matches || deleting} className="inline-flex h-10 items-center gap-2 rounded-full bg-red-700 px-4 text-sm font-semibold text-white disabled:opacity-40">
                <Trash2 className="size-4" aria-hidden /> {deleting ? 'Deleting…' : 'Delete for good'}
              </button>
              <button type="button" onClick={() => { setConfirming(false); setTyped('') }} className="inline-flex h-10 items-center rounded-full border-[1.5px] border-[#14153b] px-4 text-sm font-semibold">
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

/** Remove a student from the programme: one tap to arm it, a second to confirm. */
export function RemoveStudentButton({ programmeId, enrolmentId, name }: { programmeId: string; enrolmentId: string; name: string }) {
  const [armed, setArmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function remove() {
    setBusy(true)
    setError(null)
    const r = await call(`/api/smart-topics/programmes/${programmeId}/students/${enrolmentId}`, 'DELETE')
    setBusy(false)
    if (!r.ok) return setError(r.error)
    router.refresh()
  }

  if (!armed) {
    return (
      <button type="button" onClick={() => setArmed(true)} aria-label={`Remove ${name}`} className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-red-50 hover:text-red-700">
        <X className="size-4" aria-hidden />
      </button>
    )
  }
  return (
    <span className="flex items-center gap-2 text-xs">
      <span className="font-semibold text-red-800">Remove {name.split(' ')[0]}?</span>
      <button type="button" onClick={remove} disabled={busy} className="rounded-full bg-red-700 px-3 py-1 font-semibold text-white disabled:opacity-50">
        {busy ? '…' : 'Remove'}
      </button>
      <button type="button" onClick={() => setArmed(false)} className="font-semibold text-muted-foreground">Keep</button>
      {error && <span role="alert" className="text-red-700">{error}</span>}
    </span>
  )
}
