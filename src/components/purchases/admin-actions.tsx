'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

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
    <Select
      compact
      ariaLabel="Enquiry status"
      value={status}
      onChange={async (next) => {
        await send(`/api/shop/admin/enquiries/${id}`, 'PATCH', { status: next })
        start(() => router.refresh())
      }}
      className="w-32"
      options={[
        { value: 'new', label: 'New' },
        { value: 'contacted', label: 'Contacted' },
        { value: 'closed', label: 'Closed' },
      ]}
    />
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
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) =>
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
        <Select
          ariaLabel="Kind of product"
          value={v.kind}
          onChange={(k) => setV((p) => ({ ...p, kind: k }))}
          options={[
            { value: 'material', label: 'Study material' },
            { value: 'book', label: 'Book' },
            { value: 'test_series', label: 'Test series' },
            { value: 'smart_topics', label: 'Smart Topics programme (public)' },
          ]}
        />
        <Input required value={v.price} onChange={set('price')} inputMode="decimal" placeholder="Price in ₹" />
        <Input required value={v.title} onChange={set('title')} placeholder="Product title" className="sm:col-span-2" />
        <Input value={v.description} onChange={set('description')} placeholder="Short description (optional)" className="sm:col-span-2" />
        {v.kind === 'smart_topics' && (
          <Select
            ariaLabel="Programme it unlocks"
            className="sm:col-span-2"
            value={v.programmeId}
            onChange={(id) => setV((p) => ({ ...p, programmeId: id }))}
            options={[{ value: '', label: 'Programme it unlocks (optional)' }, ...programmes.map((p) => ({ value: p.id, label: p.title }))]}
          />
        )}
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit">Add product (saved as hidden)</Button>
    </form>
  )
}
