import { Suspense } from 'react'
import type { Metadata, Viewport } from 'next'
import { ClerkProvider } from '@clerk/nextjs'
import { APP_CONFIG } from '@/app-config'
import { MetaBuilderChat } from '@/components/metabuilder-chat'
import { InstallPromptCapture } from '@/components/pwa/install-prompt-capture'
import { ServiceWorkerRegistrar } from '@/components/pwa/service-worker'
import { Splash } from '@/components/pwa/splash'
import { Intro } from '@/components/pwa/intro'
import { authLocalization } from '@/components/auth/auth-appearance'
import { iosLaunchIcons } from '@/modules/pwa/ios-launch-screens'
import { THEME_BOOT_SCRIPT } from '@/modules/theme/domain/theme'
import './globals.css'

export const metadata: Metadata = {
  title: APP_CONFIG.name,
  description: APP_CONFIG.description,
  applicationName: APP_CONFIG.name,
  // Installable: see src/app/manifest.ts. `appleWebApp` makes iOS open a
  // home-screen launch full screen instead of as a Safari tab.
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: APP_CONFIG.shortName, statusBarStyle: 'default' },
  // `appleWebApp.capable` now renders only `mobile-web-app-capable`, and iOS
  // ignores every `apple-touch-startup-image` below without the legacy Apple tag
  // (vercel/next.js#74524) — without this line the launch screen is white.
  other: { 'apple-mobile-web-app-capable': 'yes' },
  // Declaring `icons` at all switches off Next's file-based icon links, so the
  // favicon (src/app/icon.svg) and the apple icon are named here explicitly.
  // `other` = the iOS launch images: iOS paints plain white on launch unless one
  // matches the device exactly. See src/modules/pwa/ios-launch-screens.ts.
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    other: iosLaunchIcons(),
  },
}

// The installed app's status bar — the same colour as the splash and icon.
export const viewport: Viewport = {
  themeColor: APP_CONFIG.brandColor,
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider localization={authLocalization}>
      {/* The boot script may add `.dark` before React loads, so <html>'s class can differ from the server's. */}
      <html lang="en" suppressHydrationWarning>
        <head>
          {/* Dark mode, if chosen in Settings → Appearance: applied before the first paint, so no light flash. */}
          <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
          {/* The app's type: Satoshi for text and headings (Fontshare, free for commercial use), Fraunces italic accents, Manjari for Malayalam,
              Manrope for the signed-in app (Google Fonts, OFL) with Material Symbols Rounded icons (Apache 2.0, subset). */}
          <link rel="preconnect" href="https://api.fontshare.com" crossOrigin="" />
          <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="" />
          <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700,900&display=swap" />
          {/* eslint-disable-next-line @next/next/no-page-custom-font */}
          <link
            rel="stylesheet"
            href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,600;1,9..144,500;1,9..144,600&family=Manjari:wght@400;700&family=Manrope:wght@400;500;600;700;800&display=swap"
          />
          {/* eslint-disable-next-line @next/next/no-page-custom-font, @next/next/google-font-display */}
          <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@24,500,1,0&icon_names=arrow_forward,arrow_outward,assignment,auto_awesome,calculate,campaign,check_circle,event,grid_view,groups,local_fire_department,lock,menu_book,military_tech,monitoring,newspaper,notifications,quiz,school,settings,shopping_bag,task_alt,translate,trending_up,trophy,upload&display=block" />
        </head>
        <body className="antialiased">
          {/* The JK DIRECT opening: first in the body so it paints before anything else. */}
          <Intro />
          {/* Must run before React: `beforeinstallprompt` fires early in page
              load and is never replayed. */}
          <InstallPromptCapture />
          {/* Ends the white screen on launch. The (dashboard) layout awaits the
              session and the database, and React streams nothing ABOVE a
              suspended component unless there is a boundary to flush to — so the
              whole document would wait on it. With this boundary the server
              sends <html>, the styles and the splash at once and streams the app
              in behind them. It must be the ROOT layout's: a loading.tsx inside
              the layout that does the waiting could never be what shows first. */}
          <Suspense fallback={<Splash />}>{children}</Suspense>
          {/* MetaBuilder build-collaboration widget (no-op until configured). */}
          <MetaBuilderChat />
          <ServiceWorkerRegistrar />
        </body>
      </html>
    </ClerkProvider>
  )
}
