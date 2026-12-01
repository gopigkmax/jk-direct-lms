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
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

/**
 * Constructed lazily on first use — never at import. Server Components, route
 * handlers, and tests transitively import this module; an import-time throw on a
 * missing `DATABASE_URL` would crash builds/tests that never touch the DB. The
 * connection check fires only when a query is actually issued.
 */
function getPrisma(): PrismaClient {
  if (globalForPrisma.prisma) return globalForPrisma.prisma

  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set — the database client cannot start.')
  }

  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    log: ['error', 'warn'],
  })

  globalForPrisma.prisma = client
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
