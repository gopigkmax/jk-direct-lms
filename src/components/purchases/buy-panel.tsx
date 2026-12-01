'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Script from 'next/script'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface RazorpayResponse {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}
declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open(): void }
  }
}

/**
 * Buy one product. `mode` picks the endpoint: signed-in students post to
 * /api/shop/orders (name and email come from their account); outside customers
 * post to /api/shop/public/orders and give their details here.
 */
export function BuyPanel({
  productId,
  title,
  price,
  mode,
  razorpay,
  upiId,
  payeeName,
}: {
  productId: string
  title: string
  price: string
  mode: 'student' | 'public'
  razorpay: boolean
  upiId: string | null
  payeeName: string | null
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [method, setMethod] = useState<'razorpay' | 'manual'>(razorpay ? 'razorpay' : 'manual')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [ref, setRef] = useState('')
  const [website, setWebsite] = useState('') // honeypot
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const url = mode === 'student' ? '/api/shop/orders' : '/api/shop/public/orders'

  async function fail(res: Response) {
    const b = (await res.json().catch(() => ({}))) as { error?: string }
    setError(b.error ?? 'Something went wrong')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ productId, method, paymentRef: ref, name, email, phone, website }),
      })
      if (!res.ok) return await fail(res)
      const data = (await res.json()) as {
        checkout: { keyId: string; gatewayOrderId: string; amountPaise: number } | null
      }
      if (method === 'manual' || !data.checkout) {
        setDone('Thank you! We have your payment reference and will confirm it shortly.')
        router.refresh()
        return
      }
      const c = data.checkout
      if (!window.Razorpay) {
        setError('Online payment is still loading. Please try again in a moment.')
        return
      }
      new window.Razorpay({
        key: c.keyId,
        order_id: c.gatewayOrderId,
        amount: c.amountPaise,
        currency: 'INR',
        name: 'JK Direct',
        description: title,
        prefill: { name, email, contact: phone },
        handler: async (r: RazorpayResponse) => {
          const v = await fetch('/api/shop/verify', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(r),
          })
          if (v.ok) {
            setDone('Payment received. Thank you!')
            router.refresh()
          } else {
            setError('We could not verify the payment. If money was deducted, contact us.')
          }
        },
      }).open()
    } finally {
      setBusy(false)
    }
  }

  if (done) return <p className="rounded-xl bg-[#fff1bf] p-3 text-sm font-medium">{done}</p>

  if (!open) {
    return (
      <Button type="button" onClick={() => setOpen(true)} className="w-full sm:w-auto">
        Buy for {price}
      </Button>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border bg-background p-4">
      {razorpay && <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />}
      <p className="text-sm font-semibold">
        {title} · {price}
      </p>
      {mode === 'public' && (
        <div className="grid gap-2 sm:grid-cols-2">
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
          <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" />
          <Input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone / WhatsApp" className="sm:col-span-2" />
          <input
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            className="absolute left-[-9999px]"
            name="website"
          />
        </div>
      )}
      <div className="flex flex-wrap gap-2 text-sm">
        {razorpay && (
          <label className="flex items-center gap-2">
            <input type="radio" checked={method === 'razorpay'} onChange={() => setMethod('razorpay')} />
            Pay online (UPI / card)
          </label>
        )}
        {upiId && (
          <label className="flex items-center gap-2">
            <input type="radio" checked={method === 'manual'} onChange={() => setMethod('manual')} />
            Pay by UPI and send the reference
          </label>
        )}
      </div>
      {method === 'manual' && (
        <div className="space-y-2 text-sm">
          <p>
            Pay <b>{price}</b> to UPI id <b className="select-all">{upiId}</b>
            {payeeName ? ` (${payeeName})` : ''}, then enter the UPI transaction id below.
          </p>
          <Input required value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UPI transaction id / UTR" />
        </div>
      )}
      {!razorpay && !upiId && (
        <p className="text-sm text-muted-foreground">Payments are not open yet. Please send us an enquiry.</p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || (!razorpay && !upiId)}>
          {method === 'razorpay' ? `Pay ${price}` : 'Submit payment'}
        </Button>
        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
