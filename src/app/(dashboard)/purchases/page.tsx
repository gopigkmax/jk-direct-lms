import Link from 'next/link'
import { requireAccess } from '@/modules/access/session'
import { env } from '@/env'
import { AgentNotes } from '@/components/intel/agent-notes'
import { LocalTime } from '@/components/local-time'
import { Board, Figure, ModuleHeader, SectionTitle, card } from '@/components/app-shell/module-ui'
import { cn } from '@/lib/utils'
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
  const [products, mine] = await Promise.all([listShop(purchaseRepository, 'student'), session.user ? purchaseRepository.listOrdersForUser(session.user.id) : Promise.resolve([])])
  const paidIds = new Set(mine.filter((o) => o.status === 'paid').map((o) => o.productId))
  const side = (
    <>
      {mine.length > 0 && (
        <div>
          <p className="text-base font-semibold">My purchases</p>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <Figure value={paidIds.size} label="Owned" tone="amber" />
            <Figure value={mine.filter((o) => o.status === 'pending').length} label="Awaiting" tone="slate" />
          </div>
        </div>
      )}
      {!session.isSuperAdmin && (
        <div>
          <p className="mb-2 text-base font-semibold">Have a question?</p>
          <EnquiryForm mode="student" products={products.map((p) => ({ id: p.id, title: p.title }))} />
        </div>
      )}
    </>
  )

  return (
    <div>
      <ModuleHeader
        href="/purchases"
        eyebrow="Purchases · JK Direct store"
        title="Store"
        right={
          session.isSuperAdmin ? (
            <Link
              href="/purchases/admin"
              className="inline-flex h-10 items-center rounded-full bg-[#f2b705] px-4 text-sm font-bold text-[color:var(--pc-on-color)] shadow-[0_6px_14px_-8px_rgba(217,138,0,.8)] hover:brightness-105"
            >
              Orders &amp; revenue →
            </Link>
          ) : undefined
        }
      />
      <AgentNotes place="purchases" label="Purchases" />

      <Board side={session.isSuperAdmin && mine.length === 0 ? undefined : side}>
        <section>
          <SectionTitle title="On sale" right={`${products.length} ${products.length === 1 ? 'item' : 'items'}`} />
          {products.length === 0 ? (
            <p className={cn(card, 'py-10 text-center text-sm text-muted-foreground')}>Nothing is on sale yet. New items will appear here.</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {products.map((p) => (
                <li key={p.id} className={cn(card, 'flex flex-col gap-3 overflow-hidden p-0')}>
                  <div className="bg-linear-to-br from-[#FFF2D4] to-white px-4 pt-4 pb-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-surface px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[#a86a00] uppercase shadow-[0_0_0_1px_#f3e2b3]">
                        {KIND_LABEL[p.kind] ?? p.kind}
                      </span>
                      <span className="text-lg font-semibold tabular-nums">{formatRupees(p.pricePaise)}</span>
                    </span>
                    <h3 className="mt-2.5 text-[15px] font-semibold">{p.title}</h3>
                    {p.description && <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>}
                  </div>
                  <div className="mt-auto px-4 pb-4">
                    {paidIds.has(p.id) ? (
                      <p className="inline-flex items-center rounded-full bg-[#e8effe] px-3 py-1 text-sm font-bold text-[#364a79]">✓ Purchased</p>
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
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {mine.length > 0 && (
          <section>
            <SectionTitle title="My orders" />
            <ul className={cn(card, 'divide-y divide-[#EEF0F5]')}>
              {mine.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
                  <span className="font-medium">{o.productTitle}</span>
                  <span className="text-muted-foreground">
                    {formatRupees(o.amountPaise)} · <LocalTime value={o.createdAt} mode="day" />
                  </span>
                  <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-bold capitalize', o.status === 'paid' ? 'bg-[#e8effe] text-[#364a79]' : 'bg-[#FFF2D4] text-[#7a5a00]')}>
                    {o.status === 'pending' ? 'Awaiting confirmation' : o.status}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </Board>
    </div>
  )
}
