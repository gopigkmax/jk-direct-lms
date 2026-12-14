import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@/generated/prisma/client'

/**
 * App runtime database client.
 *
 * Prisma 7 runs queries through a driver adapter — `@prisma/adapter-pg`
 * (node-postgres) over the POOLED Neon connection (`DATABASE_URL`, the
 * `-pooler` host). Migrations are a separate concern handled by the Prisma CLI
 * using the unpooled `DIRECT_URL` (see prisma.config.ts).
 *
 * A single PrismaClient is memoized on `globalThis` so Next's dev hot-reload
 * (and Railway's single long-lived process) don't leak a new connection pool.
 */
// One client per generated PrismaClient class: after `db:generate` the dev server loads a NEW class,
// and a client kept from before it has no new models (`prisma.newModel` is undefined). Keying by the
// class gives the new code a fresh client with no restart; code still on the old class keeps its own.
// Production only ever has one class, so one client.
const globalForPrisma = globalThis as unknown as { prismaByClass?: WeakMap<object, PrismaClient> }

/**
 * Constructed lazily on first use — never at import. Server Components, route
 * handlers, and tests transitively import this module; an import-time throw on a
 * missing `DATABASE_URL` would crash builds/tests that never touch the DB. The
 * connection check fires only when a query is actually issued.
 */
function getPrisma(): PrismaClient {
  const clients = (globalForPrisma.prismaByClass ??= new WeakMap())
  const cached = clients.get(PrismaClient)
  if (cached) return cached

  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set — the database client cannot start.')
  }

  const client = new PrismaClient({
    // Opening a connection takes a second or two when the database is far away, and each new one is a
    // chance to time out: keep idle ones for a minute (the default is 10 seconds) so pages reuse them.
    adapter: new PrismaPg({ connectionString, idleTimeoutMillis: 60_000 }),
    log: ['error', 'warn'],
  })

  clients.set(PrismaClient, client)
  return client
}

/**
 * Lazy proxy: accessing any property triggers `getPrisma()` on first touch, so
 * `import { prisma }` stays side-effect-free until a query runs.
 */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrisma()
    const value = Reflect.get(client, prop) as unknown
    return typeof value === 'function' ? value.bind(client) : value
  },
})
