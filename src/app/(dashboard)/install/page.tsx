import { InstallGuide } from '@/components/pwa/install-guide'
import { NotificationsToggle } from '@/components/pwa/notifications-toggle'

export const metadata = { title: 'App & notifications' }

/**
 * "This device": installing the app and its notification switch, in one place.
 *
 * Under `(dashboard)` — behind the access gate — because it is reached from the
 * install hint and the account menu of someone already using the app, and
 * because the hint suppresses itself on this exact path. The account menu link
 * matters: "don't show the hint again" would otherwise close the only door back.
 */
export default function InstallPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-10">
      <InstallGuide />
      <section className="space-y-3 border-t pt-6">
        <h2 className="text-lg font-semibold">Notifications on this device</h2>
        <p className="text-sm text-muted-foreground">
          On an iPhone or iPad, add the app to your home screen first — Apple only allows
          notifications for installed apps.
        </p>
        <div className="max-w-sm rounded-xl border">
          <NotificationsToggle />
        </div>
      </section>
    </div>
  )
}
