'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Search } from 'lucide-react'
import { tone } from '@/components/crash-course/score'
import { Err, box, call, field } from '@/components/crash-course/shared'
import { durationLabel, percentOf, topicMarks, type StudentResult } from '@/modules/crash-course/domain/crash-course'
import { dateInIst, shortDate } from '@/modules/tasks/domain/task'
import { cn } from '@/lib/utils'

type Sort = 'marks' | 'name'
type Topics = { id: string; title: string }[]
type Who = 'all' | 'attended' | 'not'

const marksText = (n: number) => String(Math.round(n * 100) / 100)

const card = 'rounded-2xl border border-[#e0e4f0] bg-surface'

/** The exams one by one: a table on wide screens, stacked on a phone. */
function Exams({ s }: { s: StudentResult }) {
  const cols = 'sm:grid sm:grid-cols-[minmax(0,1fr)_7rem_5.5rem_5.5rem_6rem] sm:items-center sm:gap-3'
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  async function reset(topicId: string, topic: string) {
    if (!window.confirm(`Let ${s.name} write “${topic}” again? Their marks and answers on it are deleted. This cannot be undone.`)) return
    setBusy(topicId)
    setError(null)
    try {
      await call(`/api/crash-course/topics/${topicId}/attempts/${s.appUserId}`, 'DELETE')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reset it')
    } finally {
      setBusy(null)
    }
  }
  return (
    <div className="mt-3 overflow-hidden rounded-2xl border-2 border-[#e0e4f0]">
      <div className={cn('hidden bg-[#1e3a8a] px-4 py-2 text-xs font-extrabold text-white', cols)}>
        <span>Exam</span>
        <span className="text-right">Marks</span>
        <span className="text-right">Percent</span>
        <span className="text-right">Accuracy</span>
        <span className="text-right">Time</span>
      </div>
      <ul className="divide-y-2 divide-[#e0e4f0]">
        {s.topics.map((t) => {
          const pct = percentOf(t.score, t.total)
          const acc = percentOf(t.correct, t.correct + t.wrong)
          const cells = [
            { label: 'Marks', value: `${marksText(t.score)} / ${t.total}` },
            { label: 'Percent', value: `${pct}%`, color: tone(pct) },
            { label: 'Accuracy', value: `${acc}%`, color: tone(acc) },
            { label: 'Time', value: t.seconds === null ? '–' : durationLabel(t.seconds) },
          ]
          return (
            <li key={t.topicId} className={cn('px-4 py-3', cols)}>
              <span className="block min-w-0">
                <b className="text-sm [overflow-wrap:anywhere]">{t.topic}</b>
                <span className="block text-xs font-semibold text-muted-foreground">
                  {t.correct} right · {t.wrong} wrong · {Math.max(0, t.total - t.correct - t.wrong)} blank · {shortDate(dateInIst(t.at))}
                </span>
                <button type="button" disabled={busy !== null} onClick={() => reset(t.topicId, t.topic)} className="mt-1.5 inline-flex h-9 items-center rounded-full border-2 border-red-200 px-3 text-xs font-extrabold text-red-700 disabled:opacity-50">
                  {busy === t.topicId ? 'Resetting…' : 'Reset exam'}
                </button>
              </span>
              <span className="mt-2 grid grid-cols-4 gap-2 sm:contents">
                {cells.map((c) => (
                  <span key={c.label} className="min-w-0 sm:text-right">
                    <span className="block text-[11px] font-bold text-muted-foreground sm:hidden">{c.label}</span>
                    <b className="text-sm whitespace-nowrap tabular-nums sm:text-base" style={{ color: c.color }}>
                      {c.value}
                    </b>
                  </span>
                ))}
              </span>
            </li>
          )
        })}
      </ul>
      <div className="px-4 empty:hidden [&>p]:mb-3">
        <Err error={error} />
      </div>
    </div>
  )
}

/** What the student scored in each topic: the thing staff come here to read. */
function TopicMarks({ s, topics }: { s: StudentResult; topics: Topics }) {
  return (
    <ul className="mt-3 divide-y divide-[#e0e4f0] border-t border-[#e0e4f0]">
      {topicMarks(s, topics).map(({ topicId, title, result: r }) => {
        const pct = r ? percentOf(r.score, r.total) : 0
        return (
          <li key={topicId} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold [overflow-wrap:anywhere]">{title}</p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#EEF0F8]" aria-hidden>
                <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: tone(pct) }} />
              </div>
            </div>
            <p className="w-24 shrink-0 text-right whitespace-nowrap tabular-nums">
              {r ? (
                <>
                  <b className="text-xl font-extrabold text-[#0a1a3f]">{marksText(r.score)}</b>
                  <span className="text-sm font-bold text-muted-foreground"> / {r.total}</span>
                </>
              ) : (
                <span className="text-xs font-extrabold text-muted-foreground">Not written</span>
              )}
            </p>
          </li>
        )
      })}
    </ul>
  )
}

function StudentCard({ s, rank, topics }: { s: StudentResult; rank: number | null; topics: Topics }) {
  const [open, setOpen] = useState(false)
  const attended = s.topics.length
  return (
    <li className={cn(card, 'p-3.5 shadow-soft sm:p-4', open && 'lg:col-span-2')}>
      <div className="flex items-start gap-3">
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold tabular-nums', rank !== null && rank <= 3 ? 'bg-[#f2b705] text-[#0a1a3f]' : 'bg-[#EEF0F8] text-[#1e3a8a]')} aria-label={rank === null ? 'No rank' : `Rank ${rank}`}>
          {rank ?? '–'}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-tight font-extrabold text-[#0a1a3f] [overflow-wrap:anywhere]">{s.name}</h3>
          <p className="text-xs font-semibold text-muted-foreground">{attended === 0 ? 'Has not written any exam' : `Accuracy ${s.accuracy}%${s.seconds ? ` · Time ${durationLabel(s.seconds)}` : ''}`}</p>
        </div>
        {attended > 0 && (
          <p className="shrink-0 text-right tabular-nums">
            <b className="text-[28px] leading-none font-extrabold text-[#0a1a3f]">{marksText(s.score)}</b>
            <span className="text-sm font-bold text-muted-foreground"> / {marksText(s.total)}</span>
            <span className="block text-sm font-extrabold" style={{ color: tone(s.percent) }}>
              {s.percent}%
            </span>
          </p>
        )}
      </div>

      {attended > 0 && (
        <>
          <TopicMarks s={s} topics={topics} />
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex h-9 w-full items-center justify-center gap-1 rounded-full bg-[#EEF0F8] text-xs font-extrabold text-[#1e3a8a]">
            {open ? 'Hide details' : 'Details'} <ChevronDown className={cn('size-4 transition', open && 'rotate-180')} aria-hidden />
          </button>
          {open && (
            <Exams s={s} />
          )}
        </>
      )}
    </li>
  )
}

/** Staff: the class's average and best first, then every student with their total and their marks in each topic. */
export function StudentResults({ students, topics }: { students: StudentResult[]; topics: Topics }) {
  const [sort, setSort] = useState<Sort>('marks')
  const [search, setSearch] = useState('')
  const [who, setWho] = useState<Who>('all')

  const sat = students.filter((s) => s.topics.length > 0)
  const average = (f: (s: StudentResult) => number) => (sat.length ? sat.reduce((n, s) => n + f(s), 0) / sat.length : 0)
  // Rank is by marks (the order they come in), whatever the list is sorted by.
  const rank = new Map(sat.map((s, i) => [s.appUserId, i + 1]))
  const list = students
    .filter((s) => who === 'all' || (who === 'attended') === s.topics.length > 0)
    .filter((s) => s.name.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : 0))

  const tabs: { key: Who; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: students.length },
    { key: 'attended', label: 'Attended', count: sat.length },
    { key: 'not', label: 'Not attended', count: students.length - sat.length },
  ]

  return (
    <div className="space-y-3">
      <dl className={cn(card, 'grid grid-cols-2 gap-px overflow-hidden bg-[#e0e4f0] shadow-soft')} aria-label="Class summary">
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

      <div className="grid grid-cols-3 gap-1 rounded-full bg-surface p-1 shadow-soft">
        {tabs.map((t) => (
          <button key={t.key} type="button" onClick={() => setWho(t.key)} aria-pressed={who === t.key} className={cn('h-9 rounded-full px-1 text-xs font-extrabold whitespace-nowrap sm:text-sm', who === t.key ? 'bg-[#1e3a8a] text-white' : 'text-[#1e3a8a]')}>
            {t.label} <span className="tabular-nums opacity-70">{t.count}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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

      {list.length === 0 ? (
        <p className={cn(box, 'text-sm font-semibold text-muted-foreground')}>{students.length === 0 ? 'No students have been added yet.' : 'No student to show here.'}</p>
      ) : (
        <ul className="grid items-start gap-2.5 lg:grid-cols-2">
          {list.map((s) => (
            <StudentCard key={s.appUserId} s={s} rank={rank.get(s.appUserId) ?? null} topics={topics} />
          ))}
        </ul>
      )}
    </div>
  )
}
