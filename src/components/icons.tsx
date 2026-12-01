import type { Icon as PhosphorIcon, IconWeight } from '@phosphor-icons/react'

/**
 * The app's icons are Phosphor (MIT), drawn DUOTONE — a soft tinted fill under a confident line —
 * instead of the plain outline set every ed-tech app uses. Import Phosphor icons from
 * '@phosphor-icons/react/dist/ssr' (works in server and client components alike) and wrap them with
 * `duo()` so they default to duotone; pass `weight` to override ('fill' for a selected state).
 *
 * Small interface glyphs (arrows, chevrons, close, spinners) stay as lucide: they are punctuation,
 * not pictures.
 */
export type AppIcon = React.ComponentType<{ className?: string; weight?: IconWeight; 'aria-hidden'?: boolean; 'aria-label'?: string }>

export function duo(Icon: PhosphorIcon): AppIcon {
  function Duotone(props: { className?: string; weight?: IconWeight; 'aria-hidden'?: boolean; 'aria-label'?: string }) {
    return <Icon weight="duotone" aria-hidden={props['aria-label'] ? undefined : true} {...props} />
  }
  Duotone.displayName = `Duo(${Icon.displayName ?? 'Icon'})`
  return Duotone
}
