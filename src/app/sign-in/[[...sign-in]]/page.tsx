import { SignIn } from '@clerk/nextjs'
import { APP_CONFIG } from '@/app-config'
import { Logo } from '@/components/logo'

export default function SignInPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 bg-muted/30 p-6">
      <Logo withWordmark />
      {/* Straight into the app, never via a page that redirects. When sign-in
          finishes in place (the Google popup inside the MetaBuilder preview
          frame), a server redirect races Clerk's post-sign-in refresh and the
          page sticks on a blank "Rendering" until reloaded. */}
      <SignIn
        fallbackRedirectUrl={APP_CONFIG.startUrl}
        signUpFallbackRedirectUrl={APP_CONFIG.startUrl}
      />
    </main>
  )
}
