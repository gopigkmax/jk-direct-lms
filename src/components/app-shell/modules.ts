import { Books, ChartLineUp, GearSix, House, ListChecks, Megaphone, ShoppingBagOpen, Sparkle, UsersThree } from '@phosphor-icons/react/dist/ssr'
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
  /** The signature feature: drawn with a gold badge in the menu. */
  featured?: boolean
}

export const MODULES: readonly AppModule[] = [
  { href: '/dashboard', label: 'Home', blurb: 'Your day at a glance', icon: duo(House) },
  { href: '/smart-topics', label: 'Smart Topics', blurb: 'Hand-picked daily topics', icon: duo(Sparkle), permission: 'smart-topic:view', featured: true },
  { href: '/tasks', label: 'Tasks', blurb: "This week's work", icon: duo(ListChecks), permission: 'task:view' },
  { href: '/subjects', label: 'Subjects', blurb: 'Notes, materials and quizzes by subject', icon: duo(Books), permission: 'subject:view' },
  // No permission on purpose: every student can open the shop. The money side
  // (/purchases/admin) is super-admin-only and checked on the page and its APIs.
  { href: '/purchases', label: 'Purchases', blurb: 'Buy materials and test series', icon: duo(ShoppingBagOpen) },
  { href: '/progress', label: 'Progress', blurb: 'How you are doing', icon: duo(ChartLineUp), permission: 'progress:view' },
  { href: '/updates', label: 'Updates', blurb: 'News and exam dates on Home', icon: duo(Megaphone), permission: 'update:manage' },
  { href: '/people', label: 'People', blurb: 'Students and their work', icon: duo(UsersThree), permission: 'people:view' },
  { href: '/settings', label: 'Settings', blurb: 'Preferences', icon: duo(GearSix), permission: 'settings:view' },
]

export function moduleFor(href: string): AppModule {
  return MODULES.find((m) => m.href === href) ?? MODULES[0]
}
