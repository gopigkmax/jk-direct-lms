import { Books, ChartLineUp, GearSix, GraduationCap, House, ListChecks, ShoppingBagOpen, Sparkle } from '@phosphor-icons/react/dist/ssr'
import { duo, type AppIcon } from '@/components/icons'

/**
 * The app's modules, in sidebar order. ONE list drives the sidebar, the mobile
 * drawer and the page headers. `permission` is the key that may see the module
 * (undefined = everyone admitted). Add a module here + a route + a permission.
 */
export interface AppModule {
  href: string
  label: string
  blurb: string
  icon: AppIcon
  permission?: string
  /** Left out of the sidebar and the phone menu for now; its pages still work at their address. */
  offMenu?: boolean
  /** The signature feature: drawn with a gold badge in the menu. */
  featured?: boolean
  /** The module's own colour: its header tile, accents and highlights. Each module has one, so each tab looks like itself. */
  tone: ModuleTone
}

export type ModuleTone = 'ink' | 'indigo' | 'gold' | 'violet' | 'green' | 'coral' | 'amber' | 'teal' | 'blue' | 'slate'

export const MODULES: readonly AppModule[] = [
  { href: '/dashboard', label: 'Home', blurb: 'Your day at a glance', icon: duo(House), tone: 'ink' },
  { href: '/smart-topics', label: 'Smart Topics', blurb: 'Hand-picked daily topics', icon: duo(Sparkle), permission: 'smart-topic:view', featured: true, tone: 'gold' },
  { href: '/advanced-topics', label: 'Advanced Topics', blurb: 'Topic-wise exams', icon: duo(GraduationCap), permission: 'advanced-topic:view', tone: 'blue' },
  { href: '/tasks', label: 'Tasks', blurb: "This week's work", icon: duo(ListChecks), permission: 'task:view', tone: 'violet' },
  // Off the menus for now; its pages still work at their address. Remove offMenu to bring it back.
  { href: '/subjects', label: 'Subjects', blurb: 'Notes, materials and quizzes by subject', icon: duo(Books), permission: 'subject:view', tone: 'green', offMenu: true },
  // No permission on purpose: every student can open the shop. The money side
  // (/purchases/admin) is super-admin-only and checked on the page and its APIs.
  { href: '/purchases', label: 'Purchases', blurb: 'Buy materials and test series', icon: duo(ShoppingBagOpen), tone: 'amber' },
  { href: '/progress', label: 'Progress', blurb: 'How you are doing', icon: duo(ChartLineUp), permission: 'progress:view', tone: 'indigo' },
  // No permission on purpose: everyone has their own app settings (theme, notifications) here. What the
  // director sets up on the same page is guarded tile by tile.
  { href: '/settings', label: 'Settings', blurb: 'Set up the app and its content', icon: duo(GearSix), tone: 'slate' },
]

/**
 * MetaBuilder Intelligence in the menus (sidebar, and the floating button on phones). Off until the
 * team agent is set up properly; the /intelligence page still answers people with intelligence:view.
 */
export const INTELLIGENCE_IN_MENU = false

export function moduleFor(href: string): AppModule {
  return MODULES.find((m) => m.href === href) ?? MODULES[0]
}

/**
 * Screens that live outside their module's own address but belong to it in the menu. The Smart Topics
 * editors (configure a session, edit a day, an exam's questions) sit under /smart-topics/… but are set-up
 * work, reached from Settings; Updates is a Settings screen too.
 */
const BELONGS_TO: { test: RegExp; href: string }[] = [
  { test: /^\/smart-topics\/[^/]+\/configure(\/|$)/, href: '/settings' },
  { test: /^\/smart-topics\/[^/]+\/day\/[^/]+\/edit(\/|$)/, href: '/settings' },
  { test: /^\/smart-topics\/(?!exam\/|day\/)[^/]+\/exam\/[^/]+$/, href: '/settings' },
  { test: /^\/updates(\/|$)/, href: '/settings' },
]

/** The phone dock's own places, in order; everything else fans out from the logo in its middle. */
const DOCK_FIRST = ['/dashboard', '/smart-topics', '/tasks', '/progress']
const DOCK_SLOTS = 4

/**
 * Splits the menu (hrefs in menu order) for the phone dock: up to four go on the dock, the
 * preferred places first, topped up from the rest so the dock is never half empty; the others
 * (Purchases, Settings…) go in the fan above the logo. Settings is the last to be promoted.
 */
export function splitForDock(hrefs: readonly string[]): { dock: string[]; fan: string[] } {
  const preferred = DOCK_FIRST.filter((h) => hrefs.includes(h))
  const others = hrefs.filter((h) => !preferred.includes(h)).sort((a, b) => Number(a === '/settings') - Number(b === '/settings'))
  const picked = new Set([...preferred, ...others].slice(0, DOCK_SLOTS))
  return { dock: hrefs.filter((h) => picked.has(h)), fan: hrefs.filter((h) => !picked.has(h)) }
}

/** Which menu entry a page sits under: the one to highlight. */
export function activeModuleHref(pathname: string): string | null {
  const special = BELONGS_TO.find((b) => b.test.test(pathname))
  if (special) return special.href
  const m = MODULES.find((x) => pathname === x.href || pathname.startsWith(x.href + '/'))
  return m?.href ?? null
}
