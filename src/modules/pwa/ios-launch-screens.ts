/**
 * Every iOS screen the app ships a launch image for.
 *
 * iOS is the one platform that builds no splash of its own for a home-screen
 * web app: it ignores the manifest's icon, name and `background_color` and
 * shows plain white until first paint. The only thing it honours is an
 * `apple-touch-startup-image` whose media query matches the device EXACTLY —
 * the right points, the right pixel ratio, the right orientation. A near miss
 * is white, so this table is the whole feature.
 *
 * `width`/`height` are CSS POINTS in portrait (what a media query reads as
 * `device-width`/`device-height`), and `scale` is the device pixel ratio. The
 * PNG itself must be points × scale.
 *
 * This table is the single source for BOTH the generator
 * (`scripts/generate-pwa-assets.ts`) and the `<link>` tags (via
 * `iosLaunchIcons()` in `src/app/layout.tsx`). They cannot drift: an image is
 * only written for a row, and only a row emits a link.
 *
 * Deliberately free of `@/` imports and non-erasable TypeScript, so the
 * generator can load it with plain `node --experimental-strip-types`.
 *
 * Figures from iosref.com/res, checked September 2026 (ported from Totality).
 */
export interface IosScreen {
  /** Which devices this row covers. Comment only — nothing matches on it. */
  readonly devices: string
  /** CSS points, portrait. */
  readonly width: number
  readonly height: number
  readonly scale: number
}

export const IOS_SCREENS: readonly IosScreen[] = [
  // iPhone
  { devices: 'iPhone 17 Pro Max, 16 Pro Max', width: 440, height: 956, scale: 3 },
  { devices: 'iPhone 17, 17 Pro, 16 Pro', width: 402, height: 874, scale: 3 },
  { devices: 'iPhone 16 Plus, 15 Pro Max, 15 Plus, 14 Pro Max', width: 430, height: 932, scale: 3 },
  { devices: 'iPhone 16, 15, 15 Pro, 14 Pro', width: 393, height: 852, scale: 3 },
  { devices: 'iPhone 16e, 14, 13, 13 Pro, 12, 12 Pro', width: 390, height: 844, scale: 3 },
  { devices: 'iPhone 11 Pro Max, XS Max', width: 414, height: 896, scale: 3 },
  { devices: 'iPhone 11, XR', width: 414, height: 896, scale: 2 },
  { devices: 'iPhone 11 Pro, XS, X', width: 375, height: 812, scale: 3 },
  { devices: 'iPhone 8 Plus, 7 Plus, 6s Plus', width: 414, height: 736, scale: 3 },
  { devices: 'iPhone SE (2nd/3rd gen), 8, 7, 6s', width: 375, height: 667, scale: 2 },
  { devices: 'iPhone SE (1st gen), 5s', width: 320, height: 568, scale: 2 },

  // iPad
  { devices: 'iPad Pro 13" (M4/M5)', width: 1032, height: 1376, scale: 2 },
  { devices: 'iPad Pro 12.9", iPad Air 13"', width: 1024, height: 1366, scale: 2 },
  { devices: 'iPad Pro 11" (M4/M5)', width: 834, height: 1210, scale: 2 },
  { devices: 'iPad Pro 11" (1st–4th gen)', width: 834, height: 1194, scale: 2 },
  { devices: 'iPad (10th gen, A16), iPad Air 11"', width: 820, height: 1180, scale: 2 },
  { devices: 'iPad (7th–9th gen)', width: 810, height: 1080, scale: 2 },
  { devices: 'iPad mini (6th gen, A17 Pro)', width: 744, height: 1133, scale: 2 },
  { devices: 'iPad Pro 10.5", iPad Air (3rd gen)', width: 834, height: 1112, scale: 2 },
  { devices: 'iPad 9.7", iPad Air 2, iPad mini (2nd–5th gen)', width: 768, height: 1024, scale: 2 },
]

/**
 * The mark's width in CSS points on the iOS launch image: the stacked JK / DIRECT
 * wordmark, centred on the brand colour, before the in-app opening screen
 * (src/components/pwa/splash.tsx, intro.tsx) takes over.
 */
export const SPLASH_MARK_POINTS = 110

export type Orientation = 'portrait' | 'landscape'

/**
 * One image per orientation. No dark IMAGE: the launch screen is the brand
 * colour (`APP_CONFIG.brandColor`) whatever the phone is set to, like the
 * Android splash (`background_color` in src/app/manifest.ts) and the icon.
 *
 * But every image is still LINKED twice, light and dark (see `iosLaunchIcons`):
 * Safari in Dark Mode skips any startup image whose media omits
 * `prefers-color-scheme`, even when every dimension matches, so a dark-mode
 * iPhone would get the plain white launch these exist to remove.
 */
export function launchImageName(screen: IosScreen, orientation: Orientation): string {
  return `${screen.width}x${screen.height}@${screen.scale}x-${orientation}.png`
}

/**
 * The `media` attribute iOS matches on. `device-width`/`device-height` are
 * always the PORTRAIT points even in landscape, which is why the same pair is
 * used for both orientations and only `orientation` differs.
 */
export function launchImageMedia(
  screen: IosScreen,
  orientation: Orientation,
  scheme: 'light' | 'dark',
): string {
  return [
    `(prefers-color-scheme: ${scheme})`,
    `(device-width: ${screen.width}px)`,
    `(device-height: ${screen.height}px)`,
    `(-webkit-device-pixel-ratio: ${screen.scale})`,
    `(orientation: ${orientation})`,
  ].join(' and ')
}

/**
 * Every launch image as a Next `IconDescriptor`, for `metadata.icons.other` —
 * the framework's own mechanism for head links. Eighty near-identical strings,
 * which gzip to about a kilobyte.
 */
export function iosLaunchIcons(): { rel: string; media: string; url: string }[] {
  return IOS_SCREENS.flatMap((screen) =>
    (['portrait', 'landscape'] as const).flatMap((orientation) =>
      (['light', 'dark'] as const).map((scheme) => ({
        rel: 'apple-touch-startup-image',
        media: launchImageMedia(screen, orientation, scheme),
        url: `/ios-launch/${launchImageName(screen, orientation)}`,
      })),
    ),
  )
}
