import { Logo } from '@/components/logo'
import { APP_CONFIG } from '@/app-config'

/** Served by the service worker when a navigation fails with no signal. */
export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <Logo withWordmark />
      <h1 className="text-2xl font-semibold">You&rsquo;re offline</h1>
      <p className="max-w-sm text-muted-foreground">
        {APP_CONFIG.name} needs a connection to load your work. Try again once you have signal — pages you
        opened recently may still be there from the back button.
      </p>
    </main>
  )
}
