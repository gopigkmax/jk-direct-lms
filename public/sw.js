/*
 * Service worker — an app-shell cache, deliberately conservative.
 *
 * Pages and API responses are NOT cached: business records must never sit in a
 * browser cache on a shared or lost phone, and a stale record is worse than no
 * record. Uploaded files never pass through here at all — they are served from
 * S3 on presigned URLs, a different origin, which the fetch handler ignores.
 * What is cached is the shell (icons, the offline page) so the installed app
 * opens instantly and says something sensible when there is no signal.
 *
 * Offline data entry needs its own queue and conflict story if an app ever
 * wants it — not a broader cache rule in this file.
 *
 * This file is static (served as-is from /public), so it cannot import
 * src/app-config.ts: the few app-specific strings below are generic on purpose.
 */
/*
 * BUMP THIS whenever a file in SHELL changes, or any cached static asset does —
 * every PNG, icon and the manifest. The fetch handler below is cache FIRST for
 * those: an installed app that already holds one never asks the network again,
 * so shipping a new icon without bumping the version means no installed app
 * ever sees it. `activate` deletes every cache whose key is not this one, which
 * is the only thing that lets a replacement through.
 *
 * Code updates do NOT need a bump: navigations are network-first and Next's
 * bundles are content-hashed. How an open app learns it is behind is the
 * version poll in src/components/pwa/update-prompt.tsx, not this file.
 *
 * Keep one line of history per bump, e.g. "v2 — new brand colour".
 */
const VERSION = 'app-shell-v4'
const SHELL = ['/offline', '/icon-192.png', '/icon-512.png', '/manifest.webmanifest']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Never cache the API or anything under an authenticated data path.
  if (url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/offline').then((r) => r ?? Response.error())))
    return
  }

  // Static assets: cache first, then network, and remember what the network gave.
  if (/\.(png|svg|ico|webmanifest|woff2?)$/.test(url.pathname) || url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ??
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(VERSION).then((c) => c.put(request, copy))
            }
            return res
          }),
      ),
    )
  }
})

/*
 * Notifications (src/modules/push). MetaBuilder sends them about a change request
 * the person filed from the chat; the app can send its own through the same path
 * (deliverToEmail in src/modules/push/infrastructure/push-delivery.ts).
 * Payload: { title, body, url, tag, workRequestId }.
 */
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Notification', {
      body: data.body || '',
      // Reminders bring Messy's picture; anything else keeps the app icon. Same-origin paths only.
      icon: typeof data.icon === 'string' && data.icon.startsWith('/') ? data.icon : '/icon-192.png',
      badge: '/icon-192.png',
      // Same tag replaces the older notification about the same request.
      tag: data.tag || undefined,
      renotify: data.renotify === false ? false : Boolean(data.tag),
      data: { url: data.url || '/', workRequestId: data.workRequestId || null },
    }),
  )
})

// Tapping it: if the app is already open, bring it forward and tell the chat to
// open the request (no reload under the person); otherwise open the app at the
// link, whose ?mb_ticket= the chat reads on load.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const data = event.notification.data || {}
  const target = new URL(data.url || '/', self.location.origin)
  if (target.origin !== self.location.origin) return
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const client = windows.find((c) => new URL(c.url).origin === self.location.origin)
      if (client) {
        // Message before focus: a focus the browser refuses must not lose the request.
        if (data.workRequestId) {
          client.postMessage({ type: 'metabuilder:open-ticket', work_request_id: data.workRequestId })
          await client.focus().catch(() => undefined)
          return
        }
        await client.focus().catch(() => undefined)
        if ('navigate' in client) {
          try {
            await client.navigate(target.href)
            return
          } catch {
            // An uncontrolled client can't be navigated; open a new window instead.
          }
        } else {
          return
        }
      }
      await self.clients.openWindow(target.href)
    })(),
  )
})
