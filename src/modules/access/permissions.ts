/**
 * PERMISSION REGISTRY — the app's capabilities, defined in CODE.
 *
 * The load-bearing idea of this module: **permissions are code, roles are data.**
 * A permission only *means* something because code checks it (via
 * `session.can(key)` / `requirePermission(key)`). Roles, by contrast, are rows a
 * client's super admin composes at runtime in /admin — bundles of the permission
 * keys listed here. So the contract when you build a feature is three steps:
 *
 *   1. Add the permission here (key + human label + group).
 *   2. Guard the code path — `await requirePermission('thing:do')` in the route /
 *      server action, and `session.can('thing:do')` to show/hide UI.
 *   3. It automatically appears as a checkbox in the /admin role editor, so the
 *      client can grant it to whatever roles their org structure needs — with no
 *      code change.
 *
 * Keys are `resource:action`. This file is APP-OWNED (it does not sync to other
 * clients): the entries below belong to the throwaway example module — replace
 * them with your app's permissions when you build it.
 *
 * Two things that are intentionally NOT permissions here:
 *   - `super_admin` implicitly has EVERY permission (the break-glass floor) — it
 *     is never composed from this list.
 *   - Managing people & roles is super-admin-only by design, so it is not a
 *     grantable permission and can't be handed to a custom role by accident.
 */
export interface PermissionDef {
  /** Stable identifier the code checks. `resource:action`. Never reuse a key for
   *  a different meaning — roles store it verbatim. */
  key: string
  /** Short human label shown as the checkbox in the role editor. */
  label: string
  /** Group heading the checkbox sits under (e.g. "Records", "Finance"). */
  group: string
  /** Optional one-liner clarifying what the permission unlocks. */
  description?: string
  /**
   * Permissions that come with this one — "creating records" includes "seeing
   * records". Applied when a person's permissions are resolved, so a role never
   * has to tick both, and the role editor shows the included ones ticked and
   * locked. One level only (an implied key's own `implies` is not followed).
   */
  implies?: readonly string[]
}

// Seeing is a permission too: give each area a `thing:view` key, guard its
// pages with it, and have the change keys imply it. Nothing is visible by
// default — a role grants what its people may see.
export const PERMISSIONS = [
  {
    // MetaBuilder Intelligence: the page that lists every note the agent left. Notes on
    // other pages ride those pages' own view keys; this one is only for the feed.
    key: 'intelligence:view',
    label: 'See MetaBuilder Intelligence',
    group: 'MetaBuilder Intelligence',
    description: 'Open the page listing every note from the MetaBuilder agent that you may see.',
  },
  {
    key: 'smart-topic:view',
    label: 'See Smart Topics',
    group: 'Study',
    description: 'Open the hand-picked daily topics and their notes.',
  },
  {
    key: 'smart-topic:manage',
    label: 'Manage Smart Topics',
    group: 'Study',
    description: 'Create programmes, write daily topics and notes, build exams, and enrol students.',
    implies: ['smart-topic:view'],
  },
  {
    key: 'advanced-topic:view',
    label: 'See Advanced Topics',
    group: 'Study',
    description: 'Open Advanced Topics and sit each topic’s exam.',
  },
  {
    key: 'advanced-topic:manage',
    label: 'Manage Advanced Topics',
    group: 'Study',
    description: 'Upload topics and questions, show or hide the section, and see every student’s marks.',
    implies: ['advanced-topic:view'],
  },
  {
    key: 'task:view',
    label: 'See weekly tasks',
    group: 'Study',
    description: 'Open the Tasks page, hand in weekly papers and sit the weekly and monthly current affairs exams.',
  },
  {
    key: 'task:manage',
    label: 'Manage weekly tasks',
    group: 'Study',
    description: 'Set up each week and its exam, check what students hand in, and run the monthly current affairs uploads and exam.',
    implies: ['task:view'],
  },
  {
    key: 'update:manage',
    label: 'Post home-screen updates',
    group: 'Coaching centre',
    description: 'Post PSC news and current affairs, and keep the exam calendar for everyone’s home screen.',
  },
  {
    key: 'subject:view',
    label: 'See subjects',
    group: 'Study',
    description: 'Open Subjects: read the important notes and take the quizzes.',
  },
  {
    key: 'subject:manage',
    label: 'Manage subjects',
    group: 'Study',
    description: 'Add notes to subjects, and write and publish quizzes (including AI-drafted ones).',
    implies: ['subject:view'],
  },
  {
    key: 'subject:practice',
    label: 'Make AI practice quizzes',
    group: 'Study',
    description: 'Make a private practice quiz from a subject’s notes with AI (a few a day).',
    implies: ['subject:view'],
  },
  {
    key: 'exam-paper:view',
    label: 'See previous year papers',
    group: 'Study',
    description: 'Open an exam’s previous year question papers and take quizzes made from them.',
  },
  {
    key: 'exam-paper:manage',
    label: 'Manage previous year papers',
    group: 'Study',
    description: 'Add previous year papers to exams, write or AI-read their questions, and publish them.',
    implies: ['exam-paper:view'],
  },
  {
    key: 'progress:view',
    label: 'See progress',
    group: 'Study',
    description: 'Open the Progress page for your own results.',
  },
  {
    key: 'progress:view-class',
    label: "See the class's progress",
    group: 'Coaching centre',
    description: 'Progress shows the whole class and every student’s results, instead of your own.',
    implies: ['progress:view'],
  },
  {
    key: 'people:view',
    label: 'See students',
    group: 'Coaching centre',
    description: 'Open the People page: students, their tasks and progress.',
  },
  {
    key: 'course:view',
    label: 'See classes, notes and mock tests',
    group: 'Classes',
    description: 'Open the Classes page, watch classes, read notes and take mock tests.',
  },
  {
    key: 'course:manage',
    label: 'Manage classes, notes and mock tests',
    group: 'Classes',
    description: 'Create courses, add classes, notes and videos, build mock tests, and publish.',
    implies: ['course:view'],
  },
  {
    key: 'record:view',
    label: 'See records',
    group: 'Records',
    description: 'Open the Example page and read its records.',
  },
  {
    key: 'record:create',
    label: 'Create records',
    group: 'Records',
    description: 'Add new records on the Example page.',
    implies: ['record:view'],
  },
] as const satisfies readonly PermissionDef[]

export type PermissionKey = (typeof PERMISSIONS)[number]['key']

/** Every valid permission key — the source of truth for validating role composition. */
export const PERMISSION_KEYS: readonly string[] = PERMISSIONS.map((p) => p.key)

export function isPermissionKey(key: string): key is PermissionKey {
  return (PERMISSION_KEYS as readonly string[]).includes(key)
}

/**
 * Drop any key that is no longer in the registry. Roles persist permission keys as
 * plain strings; if a feature (and its permission) is later removed, a role may
 * still reference a now-unknown key. Those must be silently ignored when resolving
 * access — never granted. This is the read-side fail-safe (writes validate strictly).
 */
export function filterKnownPermissions(keys: readonly string[]): string[] {
  return keys.filter(isPermissionKey)
}

/**
 * A role's ticked keys plus everything they include (`implies`), known keys
 * only. This is what a person with the role can actually do.
 */
export function withImplied(keys: readonly string[]): string[] {
  const out = new Set(filterKnownPermissions(keys))
  for (const p of PERMISSIONS as readonly PermissionDef[]) {
    if (out.has(p.key)) for (const k of p.implies ?? []) if (isPermissionKey(k)) out.add(k)
  }
  return [...out]
}

/** Permission defs grouped by `group`, for rendering the role editor. */
export function groupedPermissions(): { group: string; permissions: PermissionDef[] }[] {
  const byGroup = new Map<string, PermissionDef[]>()
  for (const p of PERMISSIONS) {
    const list = byGroup.get(p.group) ?? []
    list.push({ ...(p as PermissionDef) })
    byGroup.set(p.group, list)
  }
  return [...byGroup.entries()].map(([group, permissions]) => ({ group, permissions }))
}
