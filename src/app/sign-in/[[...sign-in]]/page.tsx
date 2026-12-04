import { SignIn } from '@clerk/nextjs'
import { APP_CONFIG } from '@/app-config'
import { authAppearance } from '@/components/auth/auth-appearance'
import { AuthScreen } from '@/components/auth/auth-screen'

export default function SignInPage() {
  return (
    <AuthScreen eyebrow="WELCOME BACK">
      {/* Straight into the app, never via a page that redirects. When sign-in
          finishes in place (the Google popup inside the MetaBuilder preview
          frame), a server redirect races Clerk's post-sign-in refresh and the
          page sticks on a blank "Rendering" until reloaded. */}
      <SignIn appearance={authAppearance} fallbackRedirectUrl={APP_CONFIG.startUrl} signUpFallbackRedirectUrl={APP_CONFIG.startUrl} />
    </AuthScreen>
  )
}
