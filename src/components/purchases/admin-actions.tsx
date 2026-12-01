'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

async function send(url: string, method: string, body: unknown): Promise<string | null> {
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  if (res.ok) return null
  return ((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'Something went wrong'
}

export function OrderActions({ id, status }: { id: string; status: string }) {
  const router = useRouter()
  const [, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  if (status !== 'pending') return null
  const act = (action: 'confirm' | 'cancel') => async () => {
    setError(await send(`/api/shop/admin/orders/${id}`, 'PATCH', { action }))
    start(() => router.refresh())
  }
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Button size="sm" onClick={act('confirm')}>Mark received</Button>
      <Button size="sm" variant="outline" onClick={act('cancel')}>Cancel</Button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  )
}

export function EnquiryStatus({ id, status }: { id: string; status: string }) {
  const router = useRouter()
  const [, start] = useTransition()
  return (
    <select
      value={status}
      onChange={async (e) => {
        await send(`/api/shop/admin/enquiries/${id}`, 'PATCH', { status: e.target.value })
        start(() => router.refresh())
      }}
      className="h-8 rounded-md border bg-background px-2 text-xs"
    >
      <option value="new">New</option>
      <option value="contacted">Contacted</option>
      <option value="closed">Closed</option>
    </select>
  )
}

export function PublishToggle({ id, published }: { id: string; published: boolean }) {
  const router = useRouter()
  const [, start] = useTransition()
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={async () => {
        await send(`/api/shop/admin/products/${id}`, 'PATCH', { published: !published })
        start(() => router.refresh())
      }}
    >
      {published ? 'Hide' : 'Publish'}
    </Button>
  )
}

export function CreateProductForm({ programmes }: { programmes: { id: string; title: string }[] }) {
  const router = useRouter()
  const [, start] = useTransition()
  const [v, setV] = useState({ kind: 'material', title: '', description: '', price: '', programmeId: '' })
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV((p) => ({ ...p, [k]: e.target.value }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const err = await send('/api/shop/admin/products', 'POST', v)
    setError(err)
    if (!err) {
      setV({ kind: 'material', title: '', description: '', price: '', programmeId: '' })
      start(() => router.refresh())
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <select value={v.kind} onChange={set('kind')} className="h-9 rounded-md border bg-background px-3 text-sm">
          <option value="material">Study material</option>
          <option value="book">Book</option>
          <option value="test_series">Test series</option>
          <option value="smart_topics">Smart Topics programme (public)</option>
        </select>
        <Input required value={v.price} onChange={set('price')} inputMode="decimal" placeholder="Price in ₹" />
        <Input required value={v.title} onChange={set('title')} placeholder="Product title" className="sm:col-span-2" />
        <Input value={v.description} onChange={set('description')} placeholder="Short description (optional)" className="sm:col-span-2" />
        {v.kind === 'smart_topics' && (
          <select value={v.programmeId} onChange={set('programmeId')} className="h-9 rounded-md border bg-background px-3 text-sm sm:col-span-2">
            <option value="">Programme it unlocks (optional)</option>
            {programmes.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit">Add product (saved as hidden)</Button>
    </form>
  )
}
