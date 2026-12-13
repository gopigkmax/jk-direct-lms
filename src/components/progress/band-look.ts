import type { PerformanceBand } from '@/modules/mentorship/domain/analysis'

/** Band names and colours on the Progress pages; "On track" wears the app's blue. */
export const BAND_LOOK: Record<PerformanceBand, { label: string; colour: string }> = {
  excellent: { label: 'Excellent', colour: '#0e9f6e' },
  'on-track': { label: 'On track', colour: '#0e9f6e' },
  'needs-attention': { label: 'Needs attention', colour: '#e8741f' },
  'falling-behind': { label: 'Falling behind', colour: '#d23c66' },
}
