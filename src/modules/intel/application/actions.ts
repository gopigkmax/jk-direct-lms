/**
 * The forms a MetaBuilder Intelligence note's button may open, declared beside the
 * route that saves them. MetaBuilder learns them from here at boot, so the list
 * changes with the code: delete a form and its button goes with it. Pair each with a
 * client form in src/components/intel/intel-forms.tsx (INTEL_FORMS).
 *
 * A note only carries the filled-in fields; the person sees the form, edits, and saves
 * through the app's own route. Nothing is written until they do.
 */
export interface IntelActionSpec {
  name: string
  label: string
  description: string
  /** The permission key saving the form needs (e.g. "record:create"). */
  permission: string
  fields: { name: string; label: string; type: 'text' | 'longtext' | 'number' | 'choice'; required?: boolean; choices?: string[] }[]
}

// APP-OWNED. Empty in the template: add one when a feature has a form the agent may fill.
export const INTEL_ACTIONS: IntelActionSpec[] = []
