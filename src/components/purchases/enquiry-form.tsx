'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/** Enquiry form. Signed-in students leave name/email blank (taken from the account). */
export function EnquiryForm({ mode, products }: { mode: 'student' | 'public'; products: { id: string; title: string }[] }) {
  const [v, setV] = useState({ name: '', email: '', phone: '', message: '', productId: '', website: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setV((p) => ({ ...p, [k]: e.target.value }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const res = await fetch(mode === 'student' ? '/api/shop/enquiries' : '/api/shop/public/enquiries', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(v),
    })
    setBusy(false)
    if (!res.ok) {
      const b = (await res.json().catch(() => ({}))) as { error?: string }
      setError(b.error ?? 'Something went wrong')
      return
    }
    setSent(true)
  }

  if (sent) return <p className="rounded-xl bg-[#fff1bf] p-4 text-sm font-medium">Thanks! We will get back to you soon.</p>

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {mode === 'public' && <Input required value={v.name} onChange={set('name')} placeholder="Your name" />}
        {mode === 'public' && <Input type="email" value={v.email} onChange={set('email')} placeholder="Email (optional)" />}
        <Input required value={v.phone} onChange={set('phone')} placeholder="Phone / WhatsApp" />
        <select value={v.productId} onChange={set('productId')} className="h-9 rounded-md border bg-background px-3 text-sm">
          <option value="">About: anything</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </div>
      <textarea
        value={v.message}
        onChange={set('message')}
        rows={3}
        placeholder="Your question"
        className="w-full rounded-md border bg-background px-3 py-2 text-sm"
      />
      <input tabIndex={-1} autoComplete="off" aria-hidden value={v.website} onChange={set('website')} className="absolute left-[-9999px]" name="website" />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" disabled={busy}>
        Send enquiry
      </Button>
    </form>
  )
}
