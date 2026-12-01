/**
 * The app's identity, in ONE place. Rebranding a new client app starts here.
 *
 * Every per-app string the shared features need — the installed app's name, the
 * colour its splash and status bar paint, where it opens, where a notification
 * lands, the prefix on the keys it keeps in the browser — reads from this object.
 * Before it existed, each port of the PWA/push layer between client apps was a
 * find-and-replace, and every port missed one.
 *
 * The mark itself is `public/brand/mark.svg` — the glyph alone, trimmed to its
 * edges, drawn in the colour it should have ON `brandColor`. After changing
 * `brandColor` or the mark:
 *   npm run gen:pwa-assets   (icons + iOS launch images, from this file)
 * and bump VERSION in `public/sw.js` so installed apps drop the old icons.
 *
 * Deliberately free of `@/` imports and non-erasable TypeScript: the asset
 * generator loads it with plain `node --experimental-strip-types`.
 */
export const APP_CONFIG = {
  /** Full name — install prompts, the manifest, the splash's accessible label. */
  name: 'JK Direct',
  /** Under the home-screen icon; keep it under ~12 characters. */
  shortName: 'JK Direct',
  description: 'JK Direct PSC Coaching, Perumbavoor — classes, notes and mock tests for Kerala PSC aspirants.',
  /** Where the installed app opens. */
  startUrl: '/dashboard',
  /**
   * Where tapping a notification lands, before `?mb_ticket=<id>` is appended so
   * the MetaBuilder chat opens on that request. Must be a page that keeps its
   * query string (a page that redirects would drop it).
   */
  notificationPath: '/dashboard',
  /**
   * The brand ground: home-screen icon, Android + iOS launch screen, the in-app
   * splash, and the status bar of the installed app. One colour on purpose, so
   * opening the app looks like the icon growing to fill the screen.
   */
  brandColor: '#14153b',
  /** Wording and digits of dates/numbers (e.g. 'en-IN', 'en-GB'). */
  locale: 'en-IN',
  /**
   * The zone times are shown in for the instant before the browser takes over
   * (then each reader sees their own) — set it to where most readers are.
   */
  timeZone: 'Asia/Kolkata',
  /** Prefix for localStorage keys and window globals — avoids clashes on shared origins (localhost). */
  storageKey: 'jkdirect',
} as const
