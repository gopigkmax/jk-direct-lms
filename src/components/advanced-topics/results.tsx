'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { RotateCcw, Search } from 'lucide-react'
import { tone } from '@/components/advanced-topics/score'
import { Err, box, call, field, iconBtn, plural } from '@/components/advanced-topics/shared'
import { durationLabel, topicMarks, type StudentResult } from '@/modules/advanced-topics/domain/advanced-topics'
import { cn } from '@/lib/utils'

type Sort = 'marks' | 'name'
type Topics = { id: string; title: string }[]
type Who = 'all' | 'attended' | 'not'

const marksText = (n: number) => String(Math.round(n * 100) / 100)

const card = 'rounded-2xl border border-[#e0e4f0] bg-surface'

/** What the student scored in each exam they wrote, in the course's order. */
function Marks({ s, topics, wide = false }: { s: StudentResult; topics: Topics; /** The desktop panel: boxes in columns, unwritten exams too. */ wide?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function reset(topicId: string, topic: string) {
    if (!window.confirm(`Let ${s.name} write “${topic}” again? Their marks and answers on it are deleted. This cannot be undone.`)) return
    setBusy(topicId)
    setError(null)
    try {
      await call(`/api/advanced-topics/topics/${topicId}/attempts/${s.appUserId}`, 'DELETE')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reset it')
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <ul className={wide ? 'mt-4 grid gap-3 2xl:grid-cols-2' : 'mt-3 divide-y divide-[#e0e4f0] border-t border-[#e0e4f0]'}>
        {topicMarks(s, topics).map(({ topicId, title, result: r }) =>
          r ? (
            <li key={topicId} className={cn('flex items-center gap-2', wide ? 'gap-3 rounded-2xl bg-[#f4f6fb] p-4' : 'py-2.5')}>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold [overflow-wrap:anywhere]">{title}</p>
                <p className="text-xs font-semibold text-muted-foreground">
                  {r.correct} right · {r.wrong} wrong{r.seconds === null ? '' : ` · ${durationLabel(r.seconds)}`}
                </p>
              </div>
              <p className="shrink-0 text-right whitespace-nowrap tabular-nums">
                <b className="text-xl font-extrabold text-[#0a1a3f]">{marksText(r.score)}</b>
                <span className="text-sm font-bold text-muted-foreground"> / {r.total}</span>
              </p>
              <button type="button" disabled={busy !== null} onClick={() => reset(topicId, title)} className={cn(iconBtn, 'size-9')} aria-label={`Reset ${title} for ${s.name}`} title="Reset exam">
                <RotateCcw className={cn('size-4', busy === topicId && 'animate-spin')} aria-hidden />
              </button>
            </li>
          ) : wide ? (
            <li key={topicId} className="flex items-center gap-3 rounded-2xl border border-dashed border-[#c9cddc] p-4">
              <p className="min-w-0 flex-1 text-sm font-bold [overflow-wrap:anywhere]">{title}</p>
              <span className="shrink-0 text-sm font-semibold text-muted-foreground">Not written</span>
            </li>
          ) : null,
        )}
      </ul>
      <Err error={error} />
    </>
  )
}

function StudentCard({ s, rank, topics }: { s: StudentResult; rank: number | null; topics: Topics }) {
  const attended = s.topics.length
  return (
    <li className={cn(card, 'p-3.5 shadow-soft sm:p-4')}>
      <div className="flex items-start gap-3">
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold tabular-nums', rank !== null && rank <= 3 ? 'bg-[#f2b705] text-[#0a1a3f]' : 'bg-[#EEF0F8] text-[#1e3a8a]')} aria-label={rank === null ? 'No rank' : `Rank ${rank}`}>
          {rank ?? '–'}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-tight font-extrabold text-[#0a1a3f] [overflow-wrap:anywhere]">{s.name}</h3>
          <p className="text-xs font-semibold text-muted-foreground">{attended === 0 ? 'Has not written any exam' : `${attended} of ${plural(attended + s.missed.length, 'exam')} written · Accuracy ${s.accuracy}%`}</p>
        </div>
        {attended > 0 && (
          <p className="shrink-0 text-right tabular-nums">
            <b className="text-[28px] leading-none font-extrabold text-[#0a1a3f]">{marksText(s.score)}</b>
            <span className="text-sm font-bold text-muted-foreground"> / {marksText(s.total)}</span>
            <span className={cn('block text-sm font-extrabold', tone(s.percent))}>
              {s.percent}%
            </span>
          </p>
        )}
      </div>

      {attended > 0 && <Marks s={s} topics={topics} />}
    </li>
  )
}

/** Desktop: the student picked in the list, with every figure and every exam. */
function StudentPanel({ s, rank, topics }: { s: StudentResult; rank: number | null; topics: Topics }) {
  const attended = s.topics.length
  const figures = [
    { label: 'Marks', value: attended ? `${marksText(s.score)} / ${marksText(s.total)}` : '–' },
    { label: 'Accuracy', value: attended ? `${s.accuracy}%` : '–' },
    { label: 'Exams written', value: `${attended} of ${attended + s.missed.length}` },
    { label: 'Time spent', value: attended ? durationLabel(s.seconds) : '–' },
  ]
  return (
    <section className={cn(card, 'p-6 shadow-soft')} aria-label={`${s.name}’s marks`}>
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-3xl leading-tight font-extrabold text-[#0a1a3f] [overflow-wrap:anywhere]">{s.name}</h3>
          <p className="text-sm font-semibold text-muted-foreground">{rank === null ? 'Has not written any exam' : `Rank ${rank}`}</p>
        </div>
        {attended > 0 && (
          <b className={cn('shrink-0 text-5xl leading-none font-extrabold tabular-nums', tone(s.percent))}>
            {s.percent}%
          </b>
        )}
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {figures.map((f) => (
          <div key={f.label} className="rounded-2xl bg-[#f4f6fb] px-4 py-3">
            <dt className="text-xs font-bold text-muted-foreground">{f.label}</dt>
            <dd className="text-xl leading-tight font-extrabold text-[#0a1a3f] tabular-nums">{f.value}</dd>
          </div>
        ))}
      </dl>
      <Marks key={s.appUserId} s={s} topics={topics} wide />
    </section>
  )
}

/** Staff: the class's average and best first, then every student with their total and their marks in each topic. */
export function StudentResults({ students, topics }: { students: StudentResult[]; topics: Topics }) {
  const [sort, setSort] = useState<Sort>('marks')
  const [search, setSearch] = useState('')
  const [who, setWho] = useState<Who>('all')
  const [pickedId, setPickedId] = useState<string | null>(null)

  const sat = students.filter((s) => s.topics.length > 0)
  const average = (f: (s: StudentResult) => number) => (sat.length ? sat.reduce((n, s) => n + f(s), 0) / sat.length : 0)
  // Rank is by marks (the order they come in), whatever the list is sorted by.
  const rank = new Map(sat.map((s, i) => [s.appUserId, i + 1]))
  const list = students
    .filter((s) => who === 'all' || (who === 'attended') === s.topics.length > 0)
    .filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : 0))

  const picked = list.find((s) => s.appUserId === pickedId) ?? list[0]

  const tabs: { key: Who; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: students.length },
    { key: 'attended', label: 'Attended', count: sat.length },
    { key: 'not', label: 'Not attended', count: students.length - sat.length },
  ]

  return (
    <div className="space-y-3 lg:space-y-4">
      <div className="space-y-3 lg:flex lg:flex-wrap lg:items-stretch lg:gap-3 lg:space-y-0">
      <dl className={cn(card, 'grid grid-cols-2 gap-px overflow-hidden bg-[#e0e4f0] shadow-soft lg:w-80')} aria-label="Class summary">
        {[
          { label: 'Average marks', value: sat.length ? marksText(average((s) => s.score)) : '–' },
          { label: 'Highest marks', value: sat.length ? marksText(Math.max(...sat.map((s) => s.score))) : '–' },
        ].map((x) => (
          <div key={x.label} className="bg-surface px-3.5 py-2.5">
            <dt className="text-[11px] font-bold text-muted-foreground">{x.label}</dt>
            <dd className="text-xl leading-tight font-extrabold text-[#0a1a3f] tabular-nums">{x.value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-3 gap-1 rounded-full bg-surface p-1 shadow-soft lg:min-w-88 lg:items-center lg:self-center">
        {tabs.map((t) => (
          <button key={t.key} type="button" onClick={() => setWho(t.key)} aria-pressed={who === t.key} className={cn('h-9 rounded-full px-1 text-xs font-extrabold whitespace-nowrap sm:text-sm', who === t.key ? 'bg-[#1e3a8a] text-white' : 'text-[#1e3a8a]')}>
            {t.label} <span className="tabular-nums opacity-70">{t.count}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:min-w-96 lg:flex-1">
        <label className="relative block flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a student" aria-label="Search a student" className={cn(field, 'pl-9')} />
        </label>
        <div className="flex items-center gap-1 rounded-full bg-surface p-1 shadow-soft">
          <span className="pl-3 text-xs font-extrabold text-muted-foreground">Sort</span>
          {(['marks', 'name'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setSort(k)} aria-pressed={sort === k} className={cn('h-9 flex-1 rounded-full px-3 text-sm font-extrabold capitalize', sort === k ? 'bg-[#1e3a8a] text-white' : 'text-[#1e3a8a]')}>
              {k}
            </button>
          ))}
        </div>
      </div>
      </div>

      {list.length === 0 ? (
        <p className={cn(box, 'text-sm font-semibold text-muted-foreground')}>{students.length === 0 ? 'No students have been added yet.' : 'No student to show here.'}</p>
      ) : (
        <>
          <ul className="grid items-start gap-2.5 lg:hidden">
            {list.map((s) => (
              <StudentCard key={s.appUserId} s={s} rank={rank.get(s.appUserId) ?? null} topics={topics} />
            ))}
          </ul>
          {/* Desktop: the class on the left, the student picked on the right. */}
          <div className="hidden items-start gap-4 lg:grid lg:grid-cols-[21rem_minmax(0,1fr)] xl:grid-cols-[25rem_minmax(0,1fr)]">
            <ul className={cn(card, 'max-h-[calc(100dvh-20rem)] min-h-80 space-y-1 overflow-y-auto p-2 shadow-soft')}>
              {list.map((s) => {
                const on = s.appUserId === picked.appUserId
                const r = rank.get(s.appUserId)
                return (
                  <li key={s.appUserId}>
                    <button type="button" onClick={() => setPickedId(s.appUserId)} aria-pressed={on} className={cn('flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition', on ? 'bg-[#1e3a8a] text-white' : 'hover:bg-[#f4f6fb]')}>
                      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold tabular-nums', r !== undefined && r <= 3 ? 'bg-[#f2b705] text-[#0a1a3f]' : on ? 'bg-white/15' : 'bg-[#EEF0F8] text-[#1e3a8a]')}>{r ?? '–'}</span>
                      <span className="min-w-0 flex-1 truncate text-base font-extrabold">{s.name}</span>
                      <span className={cn('shrink-0 text-sm font-bold tabular-nums', !on && 'text-muted-foreground')}>{s.topics.length ? `${marksText(s.score)} / ${marksText(s.total)}` : 'Not attended'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <StudentPanel s={picked} rank={rank.get(picked.appUserId) ?? null} topics={topics} />
          </div>
        </>
      )}
    </div>
  )
}
