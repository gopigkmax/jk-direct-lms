import Link from 'next/link'
import { auth } from '@clerk/nextjs/server'
import { env } from '@/env'
import { buttonVariants } from '@/components/ui/button'
import { Logo } from '@/components/logo'
import { PageContainer } from '@/components/page-container'
import { BuyPanel } from '@/components/purchases/buy-panel'
import { EnquiryForm } from '@/components/purchases/enquiry-form'
import { purchaseRepository } from '@/modules/purchases/infrastructure/prisma-purchase-repository'
import { razorpayConfigured } from '@/modules/purchases/infrastructure/razorpay-gateway'
import { listShop } from '@/modules/purchases/application/use-cases'
import { formatRupees } from '@/modules/purchases/domain/purchase'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Smart Topics programme · JK DIRECT' }

// Public (see src/proxy.ts): outside customers can buy ONLY the Smart Topics
// programme here, or send an enquiry. Students use /purchases after signing in.
export default async function BuyPage() {
  const { userId } = await auth()
  const products = await listShop(purchaseRepository, 'outside')

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="py-5">
        <PageContainer className="flex items-center justify-between">
          <Logo withWordmark />
          <Link href={userId ? '/purchases' : '/sign-in'} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            {userId ? 'Student shop' : 'Student sign in'}
          </Link>
        </PageContainer>
      </header>
      <PageContainer className="space-y-10 py-8">
        <div className="max-w-2xl">
          <span className="eyebrow">Smart Topics</span>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Your 90-day <span className="hl">PSC mentorship</span>
          </h1>
          <p className="mt-2 text-muted-foreground">
            Hand-picked daily topics, notes and exams from JK Direct PSC Coaching, Perumbavoor.
          </p>
        </div>

        {products.length === 0 ? (
          <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
            Enrolment is not open right now. Send us an enquiry below and we will tell you when it is.
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {products.map((p) => (
              <li key={p.id} className="sticker-flat space-y-3 p-5">
                <h2 className="text-lg font-semibold">{p.title}</h2>
                {p.description && <p className="text-sm text-muted-foreground">{p.description}</p>}
                <BuyPanel
                  productId={p.id}
                  title={p.title}
                  price={formatRupees(p.pricePaise)}
                  mode="public"
                  razorpay={razorpayConfigured()}
                  upiId={env.PAYMENT_UPI_ID ?? null}
                  payeeName={env.PAYMENT_PAYEE_NAME ?? null}
                />
              </li>
            ))}
          </ul>
        )}

        <section className="max-w-2xl">
          <h2 className="mb-3 text-lg font-bold">Have a question first?</h2>
          <EnquiryForm mode="public" products={products.map((p) => ({ id: p.id, title: p.title }))} />
        </section>
      </PageContainer>
    </div>
  )
}
