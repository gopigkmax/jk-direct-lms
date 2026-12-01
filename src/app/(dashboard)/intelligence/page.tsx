import { requireAccess, sessionCan } from '@/modules/access/session'
import { IntelligenceFeed } from '@/components/intel/intelligence-feed'

// Every note the MetaBuilder agent left in this app that this person may see. The notes
// themselves are filtered by the page each is on; this page only needs its own key.
export default async function IntelligencePage() {
  const session = await requireAccess()
  if (!sessionCan(session, 'intelligence:view')) {
    return (
      <div className="rounded-lg border border-dashed py-12 text-center">
        <p className="text-sm font-medium">MetaBuilder Intelligence isn’t part of your role</p>
        <p className="mt-1 text-sm text-muted-foreground">Ask whoever manages people in the app to add it to your role.</p>
      </div>
    )
  }
  return <IntelligenceFeed />
}
