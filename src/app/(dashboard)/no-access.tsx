import { UserButton } from '@clerk/nextjs'
import { Logo } from '@/components/logo'
import { PageContainer } from '@/components/page-container'
import { Card, CardContent } from '@/components/ui/card'

/**
 * Shown to a user who is signed in with Clerk but has no active `app_user` row —
 * the deny-by-default / invite-only outcome. NOT a redirect to /sign-in (they're
 * already signed in; that would loop or confuse). They get an explanation and a
 * sign-out affordance (the UserButton) so they can switch accounts.
 */
export function NoAccessScreen({ email }: { email: string | null }) {
  return (
    <div className="min-h-screen bg-muted/30">
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <PageContainer className="flex h-14 items-center justify-between">
          <Logo withWordmark />
          <UserButton />
        </PageContainer>
      </header>
      <main className="py-16">
        <PageContainer className="max-w-md">
          <Card>
            <CardContent className="space-y-3 pt-6 text-center">
              <h1 className="text-lg font-semibold tracking-tight">No access yet</h1>
              <p className="text-sm text-muted-foreground">
                {email ? (
                  <>
                    You’re signed in as <span className="font-medium text-foreground">{email}</span>,
                    but this account hasn’t been given access to this app.
                  </>
                ) : (
                  <>Your account hasn’t been given access to this app.</>
                )}
              </p>
              <p className="text-sm text-muted-foreground">
                Ask an administrator to invite you, then sign in again. If you have another
                account, use the menu above to switch.
              </p>
            </CardContent>
          </Card>
        </PageContainer>
      </main>
    </div>
  )
}
