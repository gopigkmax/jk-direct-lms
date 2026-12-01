import { SignUp } from '@clerk/nextjs'
import { APP_CONFIG } from '@/app-config'
import { Logo } from '@/components/logo'

/**
 * Creating a sign-in account. The app stays invite-only: a person who signs up
 * here but has not been added in /admin lands on the "no access" page. This page
 * exists so the first admin (SUPER_ADMIN_EMAILS) can create their account.
 */
export default function SignUpPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-muted/30 p-6">
      <Logo withWordmark />
      <SignUp fallbackRedirectUrl={APP_CONFIG.startUrl} signInFallbackRedirectUrl={APP_CONFIG.startUrl} />
    </main>
  )
}
