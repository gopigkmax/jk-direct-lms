import Link from 'next/link'
import { requireAccess } from '@/modules/access/session'
import { LocalTime } from '@/components/local-time'
import { NotInYourRole } from '@/components/app-shell/not-in-your-role'
import { PageHeader } from '@/components/app-shell/page-header'
import { CreateProductForm, EnquiryStatus, OrderActions, PublishToggle } from '@/components/purchases/admin-actions'
import { prisma } from '@/lib/db'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { adminOverview } from '@/modules/purchases/application/use-cases'
import { KIND_LABEL, formatRupees } from '@/modules/purchases/domain/purchase'

export const dynamic = 'force-dynamic'

// Finances are super-admin-only BY DESIGN: not a grantable permission, so no role
// can be handed access to revenue by accident. Every API behind it is guarded too.
export default async function PurchasesAdminPage() {
  const session = await requireAccess()
  if (!session.isSuperAdmin) return <NotInYourRole what="orders and revenue" />

  const [{ orders, enquiries, products, revenue }, programmes] = await Promise.all([
    adminOverview(purchaseRepository),
    prisma.programme.findMany({ select: { id: true, title: true }, orderBy: { title: 'asc' } }),
  ])

  return (
    <div className="space-y-10">
      <PageHeader
        href="/purchases"
        title="Orders"
        highlight="Orders"
        action={
          <Link href="/purchases" className="inline-flex min-h-9 items-center text-sm font-semibold text-[#2757b8]">
            ← Back to shop
          </Link>
        }
      />

      <section className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat label="Received" value={formatRupees(revenue.receivedPaise)} note={`${revenue.paidOrders} paid`} />
        <Stat label="Awaiting" value={formatRupees(revenue.pendingPaise)} note={`${revenue.pendingOrders} pending`} />
        <Stat label="Enquiries" value={String(enquiries.filter((e) => e.status === 'new').length)} note={`${enquiries.length} total`} />
      </section>
      {revenue.byKind.length > 0 && (
        <p className="-mt-6 text-sm text-muted-foreground">
          {revenue.byKind.map((k) => `${KIND_LABEL[k.kind] ?? k.kind}: ${formatRupees(k.receivedPaise)} (${k.orders})`).join(' · ')}
        </p>
      )}

      <section>
        <h2 className="mb-3 text-lg font-bold">Orders</h2>
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border bg-card">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="p-3">When</th><th className="p-3">Buyer</th><th className="p-3">Product</th>
                  <th className="p-3">Amount</th><th className="p-3">Payment</th><th className="p-3">Status</th><th className="p-3" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="p-3"><LocalTime value={o.createdAt} /></td>
                    <td className="p-3">
                      <p className="font-medium">{o.buyerName} <span className="text-xs text-muted-foreground">({o.buyerType === 'student' ? 'student' : 'outside'})</span></p>
                      <p className="text-xs text-muted-foreground">{o.buyerEmail}{o.buyerPhone ? ` · ${o.buyerPhone}` : ''}</p>
                    </td>
                    <td className="p-3">{o.productTitle}</td>
                    <td className="p-3 font-semibold">{formatRupees(o.amountPaise)}</td>
                    <td className="p-3 text-xs">{o.paymentMethod === 'razorpay' ? 'Online' : 'UPI'}{o.paymentRef ? <span className="block select-all text-muted-foreground">{o.paymentRef}</span> : null}</td>
                    <td className="p-3 capitalize">{o.status}</td>
                    <td className="p-3"><OrderActions id={o.id} status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Enquiries</h2>
        {enquiries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No enquiries yet.</p>
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {enquiries.map((e) => (
              <li key={e.id} className="flex flex-col gap-2 p-3 text-sm sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-medium">{e.name} · <a className="text-[#2757b8]" href={`tel:${e.phone}`}>{e.phone}</a>{e.email ? ` · ${e.email}` : ''}</p>
                  {e.productTitle && <p className="text-xs text-[#2757b8]">About: {e.productTitle}</p>}
                  {e.message && <p className="mt-1 text-muted-foreground">{e.message}</p>}
                  <p className="mt-1 text-xs text-muted-foreground"><LocalTime value={e.createdAt} /></p>
                </div>
                <EnquiryStatus id={e.id} status={e.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Products</h2>
        <ul className="mb-4 divide-y rounded-2xl border bg-card">
          {products.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <span><span className="font-medium">{p.title}</span> <span className="text-xs text-muted-foreground">· {KIND_LABEL[p.kind] ?? p.kind} · {formatRupees(p.pricePaise)}</span></span>
              <span className="flex items-center gap-2">
                <span className="text-xs">{p.published ? 'On sale' : 'Hidden'}</span>
                <PublishToggle id={p.id} published={p.published} />
              </span>
            </li>
          ))}
        </ul>
        <CreateProductForm programmes={programmes} />
      </section>
    </div>
  )
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="sticker-flat min-w-0 p-3 sm:p-4">
      <p className="truncate text-[11px] font-semibold tracking-wide text-muted-foreground uppercase sm:text-xs">{label}</p>
      <p className="mt-1 text-xl font-bold sm:text-2xl">{value}</p>
      <p className="truncate text-[11px] text-muted-foreground sm:text-xs">{note}</p>
    </div>
  )
}
