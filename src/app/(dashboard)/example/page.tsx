import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { requireAccess, sessionCan } from '@/modules/access/session'
import { recordRepository } from '@/modules/example/infrastructure/prisma-record-repository'
import { listRecords } from '@/modules/example/application/use-cases'
import { CreateRecordForm } from './create-record-form'

// A Server Component reads directly through the application layer — no HTTP
// round-trip needed for server-side reads. Writes go through the API route
// handler (see ./create-record-form.tsx and /api/example) to show that path too.
export default async function ExamplePage() {
  // Gate the create UI on a permission — the same one the API enforces. This is
  // the reference for how a role takes visible effect: a person whose role lacks
  // `record:create` sees the form disabled (and the API would 403 anyway).
  const session = await requireAccess()
  // Seeing is a permission too: without `record:view` the page says so instead
  // of showing the records (`record:create` includes it).
  if (!sessionCan(session, 'record:view')) {
    return (
      <div className="rounded-lg border border-dashed py-12 text-center">
        <p className="text-sm font-medium">Seeing records isn’t part of your role</p>
        <p className="mt-1 text-sm text-muted-foreground">Ask whoever manages people in the app to add it to your role.</p>
      </div>
    )
  }
  const canCreate = sessionCan(session, 'record:create')
  const records = await listRecords(recordRepository)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Example records</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The reference vertical slice. Source:{' '}
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">src/modules/example</code>
        </p>
      </div>

      <CreateRecordForm canCreate={canCreate} />

      <Card>
        <CardHeader>
          <CardTitle>Records ({records.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {records.length === 0 ? (
            <div className="rounded-lg border border-dashed py-12 text-center">
              <p className="text-sm font-medium">No records yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Add one above to get started.</p>
            </div>
          ) : (
            <ul className="divide-y">
              {records.map((r) => (
                <li key={r.id} className="flex items-center justify-between py-3">
                  <span className="text-sm font-medium">{r.title}</span>
                  <Badge variant={r.status === 'done' ? 'success' : 'secondary'}>{r.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
