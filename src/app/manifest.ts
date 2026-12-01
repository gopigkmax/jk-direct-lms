import type { MetadataRoute } from 'next'
import { APP_CONFIG } from '@/app-config'

/**
 * What the phone reads when the app is added to a home screen. Everything
 * app-specific comes from src/app-config.ts.
 *
 * `theme_color` matches `viewport.themeColor` in the root layout (the installed
 * app's status bar); `background_color` is what Android paints behind the icon
 * on launch. Both are the brand colour, so opening the app looks like the icon
 * growing to fill the screen — the same picture as the iOS launch images.
 *
 * Icons are generated (`npm run gen:pwa-assets`): the maskable one keeps the
 * mark inside Android's safe zone so a circle/squircle crop never clips it.
 * Add `shortcuts` here once the app has sections worth long-pressing into.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: APP_CONFIG.name,
    short_name: APP_CONFIG.shortName,
    description: APP_CONFIG.description,
    start_url: APP_CONFIG.startUrl,
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    background_color: APP_CONFIG.brandColor,
    theme_color: APP_CONFIG.brandColor,
    categories: ['productivity', 'business'],
    lang: 'en',
    dir: 'ltr',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
