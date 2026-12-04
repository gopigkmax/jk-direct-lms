import type { PerformanceBand } from '@/modules/mentorship/domain/analysis'

/** Band names and colours on the Progress pages; "On track" wears the app's blue. */
export const BAND_LOOK: Record<PerformanceBand, { label: string; colour: string }> = {
  excellent: { label: 'Excellent', colour: '#1f9d6b' },
  'on-track': { label: 'On track', colour: '#5B6BC0' },
  'needs-attention': { label: 'Needs attention', colour: '#d08a00' },
  'falling-behind': { label: 'Falling behind', colour: '#c2412d' },
}
