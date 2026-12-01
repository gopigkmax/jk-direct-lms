'use client'

import { createContext, useContext, type ComponentType, type ReactNode } from 'react'
import type { IntelNote } from '@/modules/intel/client/intel-client'

/**
 * The forms a note's button opens, by action name. APP-OWNED: add a form here when
 * src/modules/intel/application/actions.ts declares the action for the agent. A note
 * whose action has no form here shows no button.
 */
export interface IntelFormProps {
  note: IntelNote
  onClose: () => void
  /** Saved: tell the agent (the button becomes "done"), with what to say to the person. */
  onSaved: (toast: string) => void
}

export type IntelForms = Record<string, ComponentType<IntelFormProps>>

// e.g. { create_brief: CreateBriefForm }
export const INTEL_FORMS: IntelForms = {}

const Ctx = createContext<IntelForms>(INTEL_FORMS)

export function IntelFormsProvider({ forms = INTEL_FORMS, children }: { forms?: IntelForms; children: ReactNode }) {
  return <Ctx.Provider value={forms}>{children}</Ctx.Provider>
}

export function useIntelForms(): IntelForms {
  return useContext(Ctx)
}
