import Link from 'next/link'
import { requireAccess } from '@/modules/access/session'
import { env } from '@/env'
import { AgentNotes } from '@/components/intel/agent-notes'
import { LocalTime } from '@/components/local-time'
import { PageHeader } from '@/components/app-shell/page-header'
import { BuyPanel } from '@/components/purchases/buy-panel'
import { EnquiryForm } from '@/components/purchases/enquiry-form'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { razorpayConfigured } from '@/modules/purchases/infrastructure/razorpay-gateway'
import { listShop } from '@/modules/purchases/application/use-cases'
import { KIND_LABEL, formatRupees } from '@/modules/purchases/domain/purchase'

export const dynamic = 'force-dynamic'

// Open to every admitted person on purpose: students browse and buy here. The
// money side (orders received, revenue, enquiries) lives at /purchases/admin and
// is super-admin-only.
export default async function PurchasesPage() {
  const session = await requireAccess()
  const [products, mine] = await Promise.all([
    listShop(purchaseRepository, 'student'),
    session.user ? purchaseRepository.listOrdersForUser(session.user.id) : Promise.resolve([]),
  ])
  const paidIds = new Set(mine.filter((o) => o.status === 'paid').map((o) => o.productId))

  return (
    <div className="space-y-10">
      <PageHeader
        href="/purchases"
        title="Purchases"
        highlight="Purchases"
        malayalam="വാങ്ങലുകൾ"
        action={
          session.isSuperAdmin ? (
            <Link href="/purchases/admin" className="rounded-full border-[1.5px] border-[#14153b] px-4 py-1.5 text-sm font-semibold hover:bg-[#fff1bf]">
              Orders &amp; revenue →
            </Link>
          ) : undefined
        }
      />
      <AgentNotes place="purchases" label="Purchases" />

      <section>
        <h2 className="mb-3 text-lg font-bold">Study materials, test series and programmes</h2>
        {products.length === 0 ? (
          <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
            Nothing is on sale yet. New items will appear here.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {products.map((p) => (
              <li key={p.id} className="sticker-flat space-y-3 p-4">
                <div>
                  <span className="text-xs font-semibold text-[#2757b8]">{KIND_LABEL[p.kind] ?? p.kind}</span>
                  <h3 className="font-semibold">{p.title}</h3>
                  {p.description && <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>}
                </div>
                {paidIds.has(p.id) ? (
                  <p className="text-sm font-semibold text-green-700">✓ Purchased</p>
                ) : (
                  <BuyPanel
                    productId={p.id}
                    title={p.title}
                    price={formatRupees(p.pricePaise)}
                    mode="student"
                    razorpay={razorpayConfigured()}
                    upiId={env.PAYMENT_UPI_ID ?? null}
                    payeeName={env.PAYMENT_PAYEE_NAME ?? null}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">My orders</h2>
        {mine.length === 0 ? (
          <p className="text-sm text-muted-foreground">You have not bought anything yet.</p>
        ) : (
          <ul className="divide-y rounded-2xl border bg-card">
            {mine.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                <span className="font-medium">{o.productTitle}</span>
                <span className="text-muted-foreground">
                  {formatRupees(o.amountPaise)} · <LocalTime value={o.createdAt} mode="day" />
                </span>
                <span className="rounded-full bg-[#fff1bf] px-2.5 py-0.5 text-xs font-semibold capitalize">
                  {o.status === 'pending' ? 'Awaiting confirmation' : o.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">Have a question?</h2>
        <EnquiryForm mode="student" products={products.map((p) => ({ id: p.id, title: p.title }))} />
      </section>
    </div>
  )
}
