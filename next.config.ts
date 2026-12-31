import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Prisma's driver-adapter packages (and pg's native bits) must stay out of the
  // server bundle — Next would otherwise try to bundle the node-postgres driver.
  serverExternalPackages: ['@prisma/adapter-pg', 'pg', 'mupdf', 'sharp', 'heic-decode', 'libheif-js'],

  // Next blocks cross-origin access to dev resources by default, and a MetaBuilder
  // preview is always served from a different origin than localhost. Without this the
  // dev server serves correct HTML but the client bundle never initialises: the page
  // renders server-side and then silently never hydrates — no console error, every
  // button/form/login box dead. Production builds are unaffected (this is dev-only).
  allowedDevOrigins: ['*.preview-proxy.metabuilder.dev', '*.daytonaproxy01.net'],
}

export default nextConfig
