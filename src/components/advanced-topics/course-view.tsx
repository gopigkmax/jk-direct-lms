import Link from 'next/link'
import { ArrowRight, CheckCircle2, Clock, Eye, FileUp, Hourglass, ListChecks, RotateCcw, Settings2, Type, Users } from 'lucide-react'
import { EmptyState } from '@/components/app-shell/detail-ui'
import { CourseHeader } from '@/components/advanced-topics/course-header'
import { SubtitleForm, CourseSwitch, UploadFiles, UploadedFiles } from '@/components/advanced-topics/manager'
import { StudentResults } from '@/components/advanced-topics/results'
import { box } from '@/components/advanced-topics/shared'
import { TopicList } from '@/components/advanced-topics/topic-list'
import { Banner, CardTitle, Donut, PC, Sym, btnGhost, btnMain, tint } from '@/components/porcelain/ui'
import type { AdvancedBoard, TopicCard } from '@/modules/advanced-topics/application/advanced-topics'
import { askedCount, percentOf, ADVANCED_TOPICS_NAME, type StudentResult } from '@/modules/advanced-topics/domain/advanced-topics'
import { cn } from '@/lib/utils'

export type CourseTab = 'topics' | 'students' | 'settings'

interface Props {
  board: AdvancedBoard
  manager: boolean
  tab: CourseTab
  /** Every uploaded file (Settings tab). */
  files: { name: string; questions: number; topics: string }[]
  /** Set on the Students tab. */
  results: StudentResult[] | null
}

/**
 * The Advanced Topics page. Students: what to do next and where they stand, then one card per exam. Staff:
 * three tabs, Topics (upload and set up), Students (marks) and Settings (show or hide, the line under the
 * name, files). Phones stack everything; from `lg` it fills the screen like Smart Topics.
 */
export function CourseView({ board, manager, tab, files, results }: Props) {
  if (!manager) return <StudentTopics board={board} />
  const { course, topics } = board
  const tabs = [
    { key: 'topics', href: '/advanced-topics', label: 'Topics', icon: ListChecks },
    { key: 'students', href: '/advanced-topics?view=students', label: 'Students', icon: Users },
    { key: 'settings', href: '/advanced-topics?view=settings', label: 'Settings', icon: Settings2 },
  ] as const

  return (
    <div>
      <CourseHeader
        back={{ href: '/dashboard', label: 'Back to Home' }}
        title={ADVANCED_TOPICS_NAME}
        sub={course.subtitle}
        facts={[
          { label: 'Topics', value: topics.length },
          { label: 'Questions', value: topics.reduce((n, { topic }) => n + topic.questions, 0) },
          { label: 'Exams written', value: topics.reduce((n, { topic }) => n + topic.attempts, 0) },
        ]}
        right={<span className="rounded-full bg-white/15 px-2.5 py-1 lg:px-3 lg:py-1.5 lg:text-xs">{course.enabled ? 'Showing' : 'Hidden'}</span>}
        tabs={
          <nav aria-label="Advanced Topics sections" className="flex gap-1 rounded-full bg-white/10 p-1">
            {tabs.map((t) => (
              <Link key={t.key} href={t.href} aria-current={tab === t.key ? 'page' : undefined} className={cn('flex h-11 items-center gap-2 rounded-full px-4 text-sm font-extrabold transition', tab === t.key ? 'bg-[#f2b705] text-[#0a1a3f]' : 'text-white hover:bg-white/15')}>
                <t.icon className="size-4 max-xl:hidden" aria-hidden /> {t.label}
              </Link>
            ))}
          </nav>
        }
      />

      <nav aria-label="Advanced Topics sections" className="mb-3 grid grid-cols-3 gap-2 sm:gap-3 lg:hidden">
        {tabs.map((t) => (
          <Link key={t.key} href={t.href} aria-current={tab === t.key ? 'page' : undefined} className={cn('flex h-16 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-[#1e3a8a] text-sm font-extrabold shadow-soft sm:h-14 sm:flex-row sm:gap-2.5 sm:text-base', tab === t.key ? 'bg-[#1e3a8a] text-white' : 'bg-surface text-[#1e3a8a]')}>
            <t.icon className={cn('size-5', tab === t.key && 'text-[#f2b705]')} aria-hidden /> {t.label}
          </Link>
        ))}
      </nav>

      {tab === 'students' && results && <StudentResults students={results} topics={topics.filter(({ topic }) => topic.questions > 0).map(({ topic }) => ({ id: topic.id, title: topic.title }))} />}
      {tab === 'topics' && (
        <div className="grid gap-4 lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[25rem_minmax(0,1fr)]">
          <UploadFiles />
          {topics.length > 0 ? (
            <TopicList topics={topics.map(({ topic }) => ({ id: topic.id, title: topic.title, asked: askedCount(topic), minutes: topic.durationMinutes, done: topic.attempts }))} />
          ) : (
            <FirstSteps />
          )}
        </div>
      )}
      {tab === 'settings' && (
        <div className="grid gap-3 lg:grid-cols-2 lg:items-start lg:gap-4">
          <div className="space-y-3 lg:space-y-4">
            <section className={box}>
              <CardTitle icon={<Eye className="size-5" aria-hidden />} color={PC.em} title="Show to students" />
              <CourseSwitch enabled={course.enabled} className="mt-4" />
            </section>
            <section className={box}>
              <div className="mb-4">
                <CardTitle icon={<Type className="size-5" aria-hidden />} color={PC.tanInk} title="Line under the name" />
              </div>
              <SubtitleForm subtitle={course.subtitle} />
            </section>
          </div>
          <UploadedFiles files={files} />
        </div>
      )}
    </div>
  )
}

const art = (Icon: typeof Hourglass) => (
  <span className="flex size-12 items-center justify-center rounded-2xl bg-[#1e3a8a] text-white">
    <Icon className="size-6" aria-hidden />
  </span>
)

/** Desktop, before anything is uploaded: what to do, in three steps. */
function FirstSteps() {
  const steps = [
    { icon: FileUp, title: 'Upload a file', text: 'Each file becomes one topic', color: PC.em },
    { icon: ListChecks, title: 'Check the answers', text: 'Open the topic and correct any question', color: PC.tanInk },
    { icon: Users, title: 'Students write it', text: 'Their marks appear under Students', color: PC.sky },
  ]
  return (
    <div className="hidden gap-4 lg:grid">
      <Banner className="min-h-64" eyebrow="Start here" title="Upload your first question file" />
      <ol className="grid grid-cols-3 gap-4">
        {steps.map((s, i) => (
          <li key={s.title} className={cn(box, 'flex flex-col gap-3')}>
            <span className="flex items-center justify-between">
              <span className="flex size-12 items-center justify-center rounded-2xl" style={{ background: tint(s.color), color: s.color }}>
                <s.icon className="size-6" aria-hidden />
              </span>
              <b className="text-4xl leading-none font-extrabold opacity-15">{i + 1}</b>
            </span>
            <span>
              <b className="block text-lg font-extrabold">{s.title}</b>
              <span className="text-sm font-medium text-muted-foreground">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Desktop: nothing to sit yet. The illustrated banner fills the screen instead of an empty box. */
export function WaitingBanner({ title, back }: { title: string; back: { href: string; label: string } }) {
  return (
    <Banner
      className="hidden min-h-[min(30rem,calc(100dvh-10rem))] lg:flex"
      eyebrow={ADVANCED_TOPICS_NAME}
      title={title}
      actions={
        <Link href={back.href} className={btnGhost}>
          {back.label}
        </Link>
      }
    />
  )
}

function StudentTopics({ board }: { board: AdvancedBoard }) {
  const { course, topics } = board
  const header = <CourseHeader back={{ href: '/dashboard', label: 'Back to Home' }} title={ADVANCED_TOPICS_NAME} sub={course.subtitle} />
  if (!course.enabled || topics.length === 0)
    return (
      <div>
        <WaitingBanner title={course.enabled ? 'Topics are coming soon' : 'Not open right now'} back={{ href: '/dashboard', label: 'Back to Home' }} />
        <div className="lg:hidden">
        {header}
        {course.enabled ? (
          <EmptyState className="bg-surface" art={art(ListChecks)} title="Topics are coming soon" />
        ) : (
          <EmptyState
            className="bg-surface"
            art={art(Hourglass)}
            title="Not open right now"
            sub={
              <Link href="/dashboard" className="font-semibold text-[#1b3380]">
                Back to Home
              </Link>
            }
          />
        )}
        </div>
      </div>
    )

  const done = topics.filter((t) => t.score)
  const got = done.reduce((n, t) => n + t.score!.score, 0)
  const of = done.reduce((n, t) => n + t.score!.total, 0)
  const all = topics.length
  // One they have begun comes first, then the first they have not.
  const open = topics.filter((t) => !t.score && t.topic.questions > 0)
  const next = open.find((t) => t.started) ?? open[0]
  return (
    <div>
      <div className="lg:hidden">{header}</div>

      {/* Desktop: what to do next, and where they stand. */}
      <div className="mb-4 hidden gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_25rem]">
        <Banner
          className="min-h-72"
          eyebrow={course.subtitle ? `${ADVANCED_TOPICS_NAME} · ${course.subtitle}` : ADVANCED_TOPICS_NAME}
          title={next ? next.topic.title : done.length === all ? 'You have finished every exam' : 'More exams are coming soon'}
          facts={
            next && [
              { icon: <Sym name="quiz" />, text: `${askedCount(next.topic)} questions` },
              { icon: <Sym name="event" />, text: `${next.topic.durationMinutes} minutes` },
            ]
          }
          actions={
            next && (
              <Link href={`/advanced-topics/${next.topic.id}`} className={btnMain}>
                {next.started ? 'Continue exam' : 'Start exam'} <Sym name="arrow_forward" className="text-[18px]" />
              </Link>
            )
          }
        />
        <section className={cn(box, 'flex items-center justify-center gap-6 rounded-[1.9rem]')}>
          <Donut pct={percentOf(done.length, all)} color={PC.tan} className="w-36 shrink-0 xl:w-44">
            <span className="block text-4xl font-extrabold tabular-nums">
              {done.length}
              <span className="text-xl text-muted-foreground">/{all}</span>
            </span>
            <span className="block text-xs font-semibold text-fg-2">exams finished</span>
          </Donut>
          <p>
            <b className="block text-4xl leading-none font-extrabold tabular-nums">{done.length ? `${percentOf(got, of)}%` : '–'}</b>
            <span className="text-sm font-bold text-muted-foreground">your marks</span>
          </p>
        </section>
      </div>

      <section className={cn(box, 'mb-3 flex items-center gap-4 lg:hidden')}>
        <div className="min-w-0 flex-1">
          <p className="text-base font-extrabold">
            {done.length} of {all} exams finished
          </p>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-[#e6e9f3]" aria-hidden>
            <div className="h-full rounded-full bg-[#f2b705]" style={{ width: `${percentOf(done.length, all)}%` }} />
          </div>
        </div>
        {done.length > 0 && (
          <div className="shrink-0 text-right">
            <b className="block text-3xl leading-none tabular-nums">{percentOf(got, of)}%</b>
            <span className="text-xs font-bold text-muted-foreground">your marks</span>
          </div>
        )}
      </section>

      <ol className="grid gap-3 sm:grid-cols-2 lg:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
        {topics.map((t, i) => (
          <StudentTopic key={t.topic.id} card={t} n={i + 1} />
        ))}
      </ol>
    </div>
  )
}

/** One exam: what it is, and one full-width button. */
function StudentTopic({ card: c, n }: { card: TopicCard; n: number }) {
  const { topic, score, started } = c
  const href = `/advanced-topics/${topic.id}`
  const button = 'inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-extrabold transition hover:opacity-85'
  const main = cn(button, 'bg-[var(--pc-tan)] text-[color:var(--pc-on-color)]')
  return (
    <li className={cn(box, 'flex flex-col')}>
      <div className="flex flex-1 items-start gap-3">
        <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-2xl text-base font-extrabold', score ? 'bg-emerald-600 text-white' : 'bg-[#1e3a8a] text-white')}>{score ? <CheckCircle2 className="size-5" aria-label="Finished" /> : n}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base leading-snug font-extrabold [overflow-wrap:anywhere] lg:text-lg">{topic.title}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-muted-foreground">
            <Clock className="size-3.5" aria-hidden /> {askedCount(topic)} questions · {topic.durationMinutes} min
          </p>
        </div>
        {score && (
          <p className="shrink-0 text-right whitespace-nowrap">
            <b className="text-2xl leading-none tabular-nums lg:text-3xl">{score.score}</b>
            <span className="text-sm font-bold text-muted-foreground"> / {score.total}</span>
          </p>
        )}
      </div>
      <div className="mt-4 flex gap-2">
        {score ? (
          <>
            {topic.questions > 0 && (
              <Link href={`${href}?reattempt=1`} className={main}>
                <RotateCcw className="size-4" aria-hidden /> Reattempt
              </Link>
            )}
            <Link href={href} className={cn(button, 'border-2 border-[#1e3a8a]')}>
              Review
            </Link>
          </>
        ) : topic.questions > 0 ? (
          <Link href={href} className={main}>
            {started ? 'Continue exam' : 'Start exam'} <ArrowRight className="size-4" aria-hidden />
          </Link>
        ) : (
          <span className={cn(button, 'bg-[#EEF0F8] text-muted-foreground hover:opacity-100')}>Coming soon</span>
        )}
      </div>
    </li>
  )
}
