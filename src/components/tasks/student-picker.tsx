'use client'

import { useRouter } from 'next/navigation'
import { Select } from '@/components/ui/select'

/** Staff: switch the board between the whole class and one student's ticks and crosses. */
export function StudentPicker({ students, selected, weekId }: { students: { id: string; name: string }[]; selected: string | null; weekId: string | null }) {
  const router = useRouter()
  return (
    <Select
      className="w-full sm:w-64"
      ariaLabel="Show"
      value={selected ?? ''}
      options={[{ value: '', label: 'Whole class' }, ...students.map((s) => ({ value: s.id, label: s.name }))]}
      onChange={(id) => {
        const p = new URLSearchParams()
        if (id) p.set('student', id)
        if (weekId) p.set('week', weekId)
        router.push(`/tasks${p.size ? `?${p}` : ''}`, { scroll: false })
      }}
    />
  )
}
