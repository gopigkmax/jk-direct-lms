import { SignUp } from '@clerk/nextjs'
import { APP_CONFIG } from '@/app-config'
import { authAppearance } from '@/components/auth/auth-appearance'
import { AuthScreen } from '@/components/auth/auth-screen'

/**
 * Creating a sign-in account. The app stays invite-only: a person who signs up
 * here but has not been added in /admin lands on the "no access" page. This page
 * exists so the first admin (SUPER_ADMIN_EMAILS) can create their account.
 */
export default function SignUpPage() {
  return (
    <AuthScreen eyebrow="WELCOME">
      <SignUp appearance={authAppearance} fallbackRedirectUrl={APP_CONFIG.startUrl} signInFallbackRedirectUrl={APP_CONFIG.startUrl} />
    </AuthScreen>
  )
}
