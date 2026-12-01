import { APP_CONFIG } from '@/app-config'

/**
 * The JK Direct logo (`public/brand/logo.png`), with the wordmark from
 * `APP_CONFIG.shortName`. The icons and splash are generated from
 * `public/brand/mark.svg` — see src/app-config.ts.
 */
export function Logo({ withWordmark = false }: { withWordmark?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.png" alt="" width={28} height={28} className="size-7 rounded-full" />
      {withWordmark && <span className="font-semibold tracking-tight">{APP_CONFIG.shortName}</span>}
    </span>
  )
}
