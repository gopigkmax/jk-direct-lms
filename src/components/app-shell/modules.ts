import { Books, ChartLineUp, GearSix, House, ListChecks, ShoppingBagOpen, Sparkle } from '@phosphor-icons/react/dist/ssr'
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

export type ModuleTone = 'ink' | 'gold' | 'violet' | 'green' | 'coral' | 'amber' | 'teal' | 'blue' | 'slate'

export const MODULES: readonly AppModule[] = [
  { href: '/dashboard', label: 'Home', blurb: 'Your day at a glance', icon: duo(House), tone: 'ink' },
  { href: '/smart-topics', label: 'Smart Topics', blurb: 'Hand-picked daily topics', icon: duo(Sparkle), permission: 'smart-topic:view', featured: true, tone: 'gold' },
  { href: '/tasks', label: 'Tasks', blurb: "This week's work", icon: duo(ListChecks), permission: 'task:view', tone: 'violet' },
  { href: '/subjects', label: 'Subjects', blurb: 'Notes, materials and quizzes by subject', icon: duo(Books), permission: 'subject:view', tone: 'green' },
  // No permission on purpose: every student can open the shop. The money side
  // (/purchases/admin) is super-admin-only and checked on the page and its APIs.
  // Off the menu for now (Purchases for students, Orders for the director); remove offMenu to bring it back.
  { href: '/purchases', label: 'Purchases', blurb: 'Buy materials and test series', icon: duo(ShoppingBagOpen), tone: 'amber', offMenu: true },
  { href: '/progress', label: 'Progress', blurb: 'How you are doing', icon: duo(ChartLineUp), permission: 'progress:view', tone: 'teal' },
  { href: '/settings', label: 'Configure', blurb: 'Set up the app and its content', icon: duo(GearSix), permission: 'settings:view', tone: 'slate' },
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
 * work, reached from Configure; Updates is a Configure screen too.
 */
const BELONGS_TO: { test: RegExp; href: string }[] = [
  { test: /^\/smart-topics\/[^/]+\/configure(\/|$)/, href: '/settings' },
  { test: /^\/smart-topics\/[^/]+\/day\/[^/]+\/edit(\/|$)/, href: '/settings' },
  { test: /^\/smart-topics\/(?!exam\/|day\/)[^/]+\/exam\/[^/]+$/, href: '/settings' },
  { test: /^\/updates(\/|$)/, href: '/settings' },
]

/** Which menu entry a page sits under: the one to highlight. */
export function activeModuleHref(pathname: string): string | null {
  const special = BELONGS_TO.find((b) => b.test.test(pathname))
  if (special) return special.href
  const m = MODULES.find((x) => pathname === x.href || pathname.startsWith(x.href + '/'))
  return m?.href ?? null
}
