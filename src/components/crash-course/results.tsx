'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronDown, Clock, Percent, Search, Target, Trophy, type LucideIcon } from 'lucide-react'
import { Err, box, call, field, plural } from '@/components/crash-course/shared'
import { durationLabel, percentOf, type StudentResult } from '@/modules/crash-course/domain/crash-course'
import { dateInIst, shortDate } from '@/modules/tasks/domain/task'
import { cn } from '@/lib/utils'

type Sort = 'marks' | 'accuracy' | 'name'
type Who = 'all' | 'attended' | 'not'

/** Green, gold or red for how well. */
const tone = (pct: number) => (pct >= 70 ? '#047857' : pct >= 40 ? '#a16207' : '#b91c1c')

const marksText = (n: number) => String(Math.round(n * 100) / 100)

/** One labelled number, big. */
function Figure({ label, icon: Icon, value, color, bar, small }: { label: string; icon: LucideIcon; value: string; color?: string; bar?: number; /** Words like "1h 5m" need a smaller size. */ small?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col justify-center rounded-2xl bg-[#f4f6fb] p-2.5 text-center sm:p-4">
      <dt className="flex items-center justify-center gap-1.5 text-[11px] font-extrabold text-[#1e3a8a] sm:text-xs">
        <Icon className="size-4 shrink-0 max-sm:hidden" aria-hidden /> {label}
      </dt>
      <dd className={cn('mt-1.5 leading-none font-extrabold tracking-tight tabular-nums', small ? 'text-lg sm:text-2xl' : 'text-2xl sm:text-4xl')} style={{ color }}>
        {value}
      </dd>
      {bar !== undefined && (
        <dd className="mt-2 h-2 overflow-hidden rounded-full bg-[#e0e4f0]" aria-hidden>
          <span className="block h-full rounded-full" style={{ width: `${bar}%`, background: color }} />
        </dd>
      )}
    </div>
  )
}

/** Marks first and biggest, then percentage, accuracy and time; dashes when there is nothing yet. */
function Figures({ score, total, percent, accuracy, seconds, title = 'Marks' }: { score: number | null; total: number; percent: number; accuracy: number; seconds: number; title?: string }) {
  const none = score === null
  return (
    <div className="grid gap-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)]">
      <dl className="flex min-w-0 flex-col justify-center rounded-2xl bg-[#1e3a8a] px-4 py-4 text-white">
        <dt className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide uppercase">
          <Trophy className="size-4 shrink-0 text-[#f2b705]" aria-hidden /> {title}
        </dt>
        <dd className="mt-1 text-6xl leading-none font-extrabold tracking-tight whitespace-nowrap tabular-nums">
          {none ? '–' : marksText(score)}
          {!none && <span className="text-2xl font-bold text-[#d6e2ff]"> / {marksText(total)}</span>}
        </dd>
      </dl>
      <dl className="grid grid-cols-3 gap-2">
        <Figure label="Percent" icon={Percent} value={none ? '–' : `${percent}%`} color={none ? undefined : tone(percent)} bar={none ? undefined : percent} />
        <Figure label="Accuracy" icon={Target} value={none ? '–' : `${accuracy}%`} color={none ? undefined : tone(accuracy)} bar={none ? undefined : accuracy} />
        <Figure label="Time" icon={Clock} value={none || !seconds ? '–' : durationLabel(seconds)} small />
      </dl>
    </div>
  )
}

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
        {s.missed.map((title) => (
          <li key={title} className="flex items-center justify-between gap-3 px-4 py-3">
            <b className="min-w-0 text-sm [overflow-wrap:anywhere]">{title}</b>
            <span className="shrink-0 rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-red-700">Not attended</span>
          </li>
        ))}
      </ul>
      <div className="px-4 empty:hidden [&>p]:mb-3">
        <Err error={error} />
      </div>
    </div>
  )
}

function StudentCard({ s, rank }: { s: StudentResult; rank: number | null }) {
  const [open, setOpen] = useState(false)
  const attended = s.topics.length
  const exams = attended + s.missed.length
  return (
    <li className={cn(box, 'overflow-hidden')}>
      <div className="flex items-center gap-3 sm:gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[#1e3a8a] text-2xl font-extrabold text-white uppercase max-sm:hidden" aria-hidden>
          {s.name.slice(0, 1)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-2xl leading-tight font-extrabold text-[#0a1a3f] [overflow-wrap:anywhere] sm:text-3xl">{s.name}</h3>
          <p className="mt-0.5 text-sm font-bold text-muted-foreground">
            {attended ? `${attended} of ${plural(exams, 'exam')} attended` : 'Has not attended any exam'}
            {attended > 0 && s.missed.length > 0 && <span className="whitespace-nowrap text-red-700"> · {s.missed.length} left</span>}
          </p>
        </div>
        {rank !== null ? (
          <span className={cn('shrink-0 rounded-2xl px-3 py-1.5 text-center', rank <= 3 ? 'bg-[#f2b705] text-[#0a1a3f]' : 'bg-[#EEF0F8] text-[#1e3a8a]')}>
            <span className="block text-[10px] font-extrabold uppercase">Rank</span>
            <b className="block text-xl leading-none tabular-nums">{rank}</b>
          </span>
        ) : (
          <span className="shrink-0 rounded-full bg-red-50 px-3 py-1 text-xs font-extrabold text-red-700 max-sm:hidden">Not attended</span>
        )}
      </div>

      {attended > 0 && (
        <>
          <div className="mt-4">
            <Figures score={s.score} total={s.total} percent={s.percent} accuracy={s.accuracy} seconds={s.seconds} />
          </div>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
            {[
              { label: 'Right', value: s.correct, cls: 'bg-emerald-50 text-emerald-800' },
              { label: 'Wrong', value: s.wrong, cls: 'bg-red-50 text-red-800' },
              { label: 'Left blank', value: s.unanswered, cls: 'bg-[#EEF0F8] text-[#0a1a3f]' },
            ].map((x) => (
              <div key={x.label} className={cn('flex items-baseline justify-center gap-2 rounded-xl py-2 max-sm:flex-col max-sm:items-center max-sm:gap-0', x.cls)}>
                <dd className="text-2xl leading-none font-extrabold tabular-nums">{x.value}</dd>
                <dt className="text-xs font-bold">{x.label}</dt>
              </div>
            ))}
          </dl>
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full border-2 border-[#1e3a8a] text-sm font-extrabold text-[#1e3a8a]">
            {open ? 'Hide exams' : 'See each exam'} <ChevronDown className={cn('size-4 transition', open && 'rotate-180')} aria-hidden />
          </button>
          {open && <Exams s={s} />}
        </>
      )}
    </li>
  )
}

/** Staff: the class's averages first, then every student by name with their marks, percentage, accuracy and time. */
export function StudentResults({ students }: { students: StudentResult[] }) {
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
    .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'accuracy' ? b.accuracy - a.accuracy : 0))

  const tabs: { key: Who; label: string; count: number }[] = [
    { key: 'all', label: 'All students', count: students.length },
    { key: 'attended', label: 'Attended', count: sat.length },
    { key: 'not', label: 'Not attended', count: students.length - sat.length },
  ]

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {tabs.map((t) => (
          <button key={t.key} type="button" onClick={() => setWho(t.key)} aria-pressed={who === t.key} className={cn('rounded-2xl border-2 px-2 py-3 text-center shadow-soft', who === t.key ? 'border-[#1e3a8a] bg-[#1e3a8a] text-white' : 'border-transparent bg-surface text-[#1e3a8a]')}>
            <b className="block text-3xl leading-none tabular-nums">{t.count}</b>
            <span className="mt-1 block text-xs font-extrabold sm:text-sm">{t.label}</span>
          </button>
        ))}
      </div>

      <section className={box}>
        <h2 className="mb-2 text-base font-extrabold text-[#0a1a3f]">Class average</h2>
        <Figures title="Average marks" score={sat.length ? average((s) => s.score) : null} total={average((s) => s.total)} percent={Math.round(average((s) => s.percent))} accuracy={Math.round(average((s) => s.accuracy))} seconds={average((s) => s.seconds)} />
      </section>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative block flex-1">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a student" aria-label="Search a student" className={cn(field, 'pl-9')} />
        </label>
        <div className="flex items-center gap-1 rounded-full bg-surface p-1 shadow-soft">
          <span className="pl-3 text-xs font-extrabold text-muted-foreground">Sort</span>
          {(['marks', 'accuracy', 'name'] as const).map((k) => (
            <button key={k} type="button" onClick={() => setSort(k)} aria-pressed={sort === k} className={cn('h-9 flex-1 rounded-full px-3 text-sm font-extrabold capitalize', sort === k ? 'bg-[#1e3a8a] text-white' : 'text-[#1e3a8a]')}>
              {k}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <p className={cn(box, 'text-sm font-semibold text-muted-foreground')}>{students.length === 0 ? 'No students have been added yet.' : 'No student to show here.'}</p>
      ) : (
        <ul className="space-y-3">
          {list.map((s) => (
            <StudentCard key={s.appUserId} s={s} rank={rank.get(s.appUserId) ?? null} />
          ))}
        </ul>
      )}
    </div>
  )
}
