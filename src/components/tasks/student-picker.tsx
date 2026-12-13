'use client'

import { useRouter } from 'next/navigation'
import { Users } from 'lucide-react'

/** Staff: switch the board between the whole class and one student's ticks and crosses. */
export function StudentPicker({ students, selected, weekId }: { students: { id: string; name: string }[]; selected: string | null; weekId: string | null }) {
  const router = useRouter()
  return (
    <label className="relative flex h-10 w-full items-center gap-2 rounded-full border border-border bg-surface pr-3 pl-3.5 text-sm shadow-[0_1px_2px_rgba(20,21,59,0.05)] sm:w-64">
      <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="sr-only">Show</span>
      <select
        value={selected ?? ''}
        onChange={(e) => {
          const p = new URLSearchParams()
          if (e.target.value) p.set('student', e.target.value)
          if (weekId) p.set('week', weekId)
          router.push(`/tasks${p.size ? `?${p}` : ''}`, { scroll: false })
        }}
        className="h-full min-w-0 flex-1 cursor-pointer appearance-none bg-transparent font-semibold outline-none"
      >
        <option value="">Whole class</option>
        {students.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <span className="pointer-events-none text-muted-foreground" aria-hidden>
        ▾
      </span>
    </label>
  )
}
