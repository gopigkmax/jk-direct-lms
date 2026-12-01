import Link from 'next/link'
import { Logo } from '@/components/logo'
import { buttonVariants } from '@/components/ui/button'
import { APP_CONFIG } from '@/app-config'

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <Logo withWordmark />
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="max-w-sm text-muted-foreground">
        The link may be old, or the page may have moved.
      </p>
      <Link href={APP_CONFIG.startUrl} className={buttonVariants()}>
        Go to {APP_CONFIG.shortName}
      </Link>
    </main>
  )
}
