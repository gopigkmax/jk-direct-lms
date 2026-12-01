import 'dotenv/config'
import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // DIRECT_URL = unpooled Neon connection used by `prisma migrate` / the CLI.
    //
    // Falls back to DATABASE_URL because a MetaBuilder preview database overrides
    // only ONE env key (the app's DATABASE_URL) with the session's Neon branch —
    // DIRECT_URL is left unset. Without this fallback a build session migrates the
    // placeholder (or the source DB) while the app reads the branch, so the new
    // column is missing exactly where it's being previewed. Leave DIRECT_URL unset
    // in the MetaBuilder builder env; production (Railway) still sets it and wins.
    //
    // The final placeholder keeps `prisma generate` (which never connects) working
    // in CI without creds — never let a missing env throw at import. `||`, not
    // `??`: MetaBuilder blanks variables rather than deleting them, and a blank
    // DIRECT_URL must fall through to DATABASE_URL, not become the URL.
    url:
      process.env.DIRECT_URL ||
      process.env.DATABASE_URL ||
      'postgresql://localhost/placeholder',
  },
})
