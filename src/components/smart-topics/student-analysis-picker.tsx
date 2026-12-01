'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { StudentAnalysis } from '@/modules/mentorship/application/use-cases'
import { MyAnalysis } from './my-analysis'

/**
 * The director's "Analysis": pick ONE student from the dropdown and see exactly the analysis that
 * student sees. Switching happens in place — nothing navigates.
 */
export function StudentAnalysisPicker({ students }: { students: StudentAnalysis[] }) {
  const [id, setId] = useState(students[0]?.enrolmentId ?? '')
  const current = students.find((s) => s.enrolmentId === id) ?? students[0]

  if (!current) {
    return (
      <section id="analysis" className="st-glass scroll-mt-20 p-5 sm:p-6">
        <h2 className="st-display text-2xl">Analysis</h2>
        <p className="mt-3 text-sm text-muted-foreground">No students on this programme yet. Once you add students, pick one here to see their analysis.</p>
      </section>
    )
  }

  return (
    <MyAnalysis
      title="Analysis"
      analysis={current.analysis}
      control={
        <label className="relative inline-flex items-center">
          <span className="sr-only">Student</span>
          <select
            value={current.enrolmentId}
            onChange={(e) => setId(e.target.value)}
            className="h-9 max-w-[16rem] appearance-none truncate rounded-lg border border-border bg-white py-1 pr-9 pl-3 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[#2757b8]/30"
          >
            {students.map((s) => (
              <option key={s.enrolmentId} value={s.enrolmentId}>
                {s.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 size-4 text-muted-foreground" aria-hidden />
        </label>
      }
    />
  )
}
