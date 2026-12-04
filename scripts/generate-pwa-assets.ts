/**
 * Every image the installed app needs, generated from two inputs:
 *   - `APP_CONFIG.brandColor` (src/app-config.ts) — the ground colour
 *   - `public/brand/mark.svg` — the glyph, trimmed to its edges
 *
 * Run:  npm run gen:pwa-assets
 *
 * Writes (and you commit):
 *   src/app/icon.svg                 browser tab favicon
 *   public/icon-192.png, icon-512.png, icon-maskable-512.png   manifest icons
 *   public/apple-touch-icon.png      iOS home-screen icon (iOS rounds it itself;
 *                                    a transparent one would be filled black)
 *   public/ios-launch/*.png          iOS launch images, one per screen row in
 *                                    src/modules/pwa/ios-launch-screens.ts
 *
 * Re-run after changing the colour, the mark, or the screen table, then bump
 * VERSION in public/sw.js (icons are cached first — without a bump no installed
 * app ever sees the new ones). Pushing ~40 PNGs over HTTPS can fail with
 * "RPC failed; HTTP 400": `git -c http.postBuffer=157286400 push`.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { APP_CONFIG } from '../src/app-config.ts'
import { IOS_SCREENS, launchImageName, SPLASH_MARK_POINTS } from '../src/modules/pwa/ios-launch-screens.ts'

const ROOT = process.cwd()
const PUBLIC = path.join(ROOT, 'public')
const LAUNCH_DIR = path.join(PUBLIC, 'ios-launch')
const MARK = path.join(PUBLIC, 'brand', 'mark.svg')
const GROUND = APP_CONFIG.brandColor

/** Mark width as a share of the icon. The mark is the stacked JK / DIRECT wordmark, so it fills most of the tile. */
const ICON_MARK_RATIO = 0.62
/** Android crops maskable icons to a circle inside the central 80%; the stack's corners stay inside it. */
const MASKABLE_MARK_RATIO = 0.5

async function markPng(widthPx: number): Promise<Buffer> {
  // Rasterise the SVG at the target size (density scales the vector, so edges stay crisp).
  const svg = await readFile(MARK)
  const meta = await sharp(svg).metadata()
  const density = Math.max(72, Math.ceil((72 * widthPx) / (meta.width ?? widthPx)))
  return sharp(svg, { density }).resize({ width: widthPx }).png().toBuffer()
}

async function tile(size: number, ratio: number): Promise<Buffer> {
  const mark = await markPng(Math.round(size * ratio))
  return sharp({ create: { width: size, height: size, channels: 4, background: GROUND } })
    .composite([{ input: mark, gravity: 'centre' }])
    .png({ compressionLevel: 9 })
    .toBuffer()
}

async function icons() {
  await writeFile(path.join(PUBLIC, 'icon-192.png'), await tile(192, ICON_MARK_RATIO))
  await writeFile(path.join(PUBLIC, 'icon-512.png'), await tile(512, ICON_MARK_RATIO))
  await writeFile(path.join(PUBLIC, 'icon-maskable-512.png'), await tile(512, MASKABLE_MARK_RATIO))
  await writeFile(path.join(PUBLIC, 'apple-touch-icon.png'), await tile(180, ICON_MARK_RATIO))

  // Favicon: the same tile as an SVG, the mark embedded so it stays one file.
  const markSvg = (await readFile(MARK)).toString('base64')
  const inner = 32 * ICON_MARK_RATIO
  const offset = (32 - inner) / 2
  const favicon =
    `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">` +
    `<rect width="32" height="32" rx="7" fill="${GROUND}"/>` +
    `<image x="${offset}" y="${offset}" width="${inner}" height="${inner}" href="data:image/svg+xml;base64,${markSvg}"/>` +
    `</svg>\n`
  await writeFile(path.join(ROOT, 'src', 'app', 'icon.svg'), favicon)
}

async function launchImages() {
  // From empty, so a device dropped from the table leaves no orphan PNG behind.
  await rm(LAUNCH_DIR, { recursive: true, force: true })
  await mkdir(LAUNCH_DIR, { recursive: true })
  let bytes = 0
  let files = 0
  for (const screen of IOS_SCREENS) {
    for (const orientation of ['portrait', 'landscape'] as const) {
      const portrait = orientation === 'portrait'
      const width = (portrait ? screen.width : screen.height) * screen.scale
      const height = (portrait ? screen.height : screen.width) * screen.scale
      const mark = await markPng(Math.round(SPLASH_MARK_POINTS * screen.scale))
      const png = await sharp({ create: { width, height, channels: 4, background: GROUND } })
        .composite([{ input: mark, gravity: 'centre' }])
        .png({ compressionLevel: 9 })
        .toBuffer()
      await writeFile(path.join(LAUNCH_DIR, launchImageName(screen, orientation)), png)
      bytes += png.length
      files++
    }
  }
  console.log(`${files} launch images · ${(bytes / 1024).toFixed(0)} KB total`)
}

async function main() {
  await icons()
  await launchImages()
  console.log('Icons + favicon written. Bump VERSION in public/sw.js, then commit.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
