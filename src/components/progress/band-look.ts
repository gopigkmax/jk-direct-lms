import type { PerformanceBand } from '@/modules/mentorship/domain/analysis'

/** The four classes of student on the Progress pages: green, yellow, orange, red. */
export const BAND_LOOK: Record<PerformanceBand, { label: string; colour: string }> = {
  excellent: { label: 'Excellent', colour: '#0e9f6e' },
  'on-track': { label: 'On track', colour: '#c99a06' },
  'needs-attention': { label: 'Needs attention', colour: '#e8741f' },
  'falling-behind': { label: 'Falling behind', colour: '#dc2f2f' },
}
