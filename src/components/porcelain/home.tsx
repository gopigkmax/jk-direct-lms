import Link from 'next/link'
import { cn } from '@/lib/utils'
import { AreaChart, Banner, CardTitle, Donut, PC, Podium, Sym, TextLink, btnDark, btnGhost, btnMain, btnSoft, card, tint, type PodiumPerson } from './ui'
import { AutoScrollList } from './auto-scroll-list'
import { PaperTile, type PaperTileData } from './paper-tile'
import { RankMove as MoveArrow } from '@/components/progress/rank-move'
import type { RankMove } from '@/modules/mentorship/domain/gamification'

export interface Action {
  href: string
  label: string
}

export interface HomeData {
  banner: Omit<React.ComponentProps<typeof Banner>, 'actions' | 'className'> & { primary: Action; secondary?: Action }
  ring: { title: string; value: number; total: number; caption: string; action: Action }
  exam: { days: number | null; title: string; date: string | null; action: Action }
  tiles: PaperTileData[]
  noTiles: string
  chart: { title: string; big: string; caption: string; values: number[]; empty: string; badge?: string }
  news: { id: string; tag: 'PSC' | 'News'; title: string; link: string | null; source: string | null; ml?: boolean }[]
  canPost: boolean
  /** Set only when the monthly exam is a few days off or open: a blinking label on the banner. */
  examSoon?: { label: string; href: string }
  podium: { title: string; people: PodiumPerson[]; href: string; empty: string; /** Your own place, when you are below the top three. */ you?: { rank: number; value: string; move: RankMove } }
}

/**
 * Home. From `lg` it is exactly one screen tall (three bands that share the height), so nothing needs
 * scrolling on a laptop; below that the same boxes stack, compact.
 */
export function PorcelainHome({ data, children, promo }: { data: HomeData; /** The page's notes strip. */ children?: React.ReactNode; /** A slim advert above the first band (the crash course); Home gives it its height. */ promo?: React.ReactNode }) {
  const { banner, ring, exam, tiles, chart, news, podium } = data
  const { primary, secondary, ...bannerProps } = banner
  return (
    <div>
      {children}
      {promo}
      <div style={promo ? ({ '--promo-h': '7rem' } as React.CSSProperties) : undefined} className="grid gap-3 xl:-mb-4 xl:h-[calc(100dvh-var(--bar-h)-var(--view-as-h,0px)-var(--promo-h,0px)-2rem)] xl:max-h-[60rem] xl:min-h-[37rem] xl:grid-rows-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.05fr)] xl:gap-4">
        {/* Today, and the next exam */}
        <div className="grid min-h-0 grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1fr)_14rem_16rem] xl:grid-cols-[minmax(0,1fr)_15rem_18rem] xl:gap-4">
          <Banner
            {...bannerProps}
            flag={
              data.examSoon && (
                <Link href={data.examSoon.href} className="mb-2 inline-flex min-h-9 items-center gap-2 self-start rounded-full bg-[#f2b705] px-3.5 text-xs font-extrabold text-[color:var(--pc-on-color)] motion-safe:animate-[blink_1.4s_ease-in-out_infinite]">
                  <span className="size-2 rounded-full bg-current" aria-hidden />
                  {data.examSoon.label}
                </Link>
              )
            }
            className="col-span-2 lg:col-span-1"
            actions={
              <>
                <Link href={primary.href} className={btnMain}>
                  {primary.label} <Sym name="arrow_forward" className="text-[18px]" />
                </Link>
                {secondary && (
                  <Link href={secondary.href} className={btnGhost}>
                    {secondary.label}
                  </Link>
                )}
              </>
            }
          />

          <section className={cn(card, 'col-span-2 flex min-h-56 flex-col gap-2 p-4 max-sm:col-span-1 max-sm:min-h-0 max-sm:p-3 max-sm:[&_h2]:text-[13px] max-sm:[&>div:first-child>span]:hidden sm:col-span-1 sm:min-h-0')}>
            <CardTitle icon={<Sym name="groups" />} color={PC.em} title={ring.title} />
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <Donut pct={ring.total ? (ring.value / ring.total) * 100 : 0} color={PC.em} className="h-full max-h-40 min-h-24 max-sm:h-20 max-sm:min-h-20">
                <span className="block text-3xl font-extrabold tabular-nums">{ring.value}</span>
                <span className="block text-[11px] font-semibold text-fg-2 max-sm:text-[9px]">{ring.caption}</span>
              </Donut>
            </div>
            <Link href={ring.action.href} className={cn(btnSoft, 'min-h-9 px-3 text-[13px]')} style={{ background: tint(PC.em, 12) }}>
              {ring.action.label}
            </Link>
          </section>

          {/* The next exam: the days left lead. */}
          <section className={cn(card, 'relative isolate col-span-2 flex min-h-64 flex-col overflow-hidden p-4 text-center max-sm:col-span-1 max-sm:min-h-0 max-sm:p-3 sm:col-span-1 sm:min-h-56 xl:min-h-0')}>
            <p className="flex flex-1 flex-col items-center justify-center pt-1 xl:min-h-0 xl:[container-type:size]">
              <span className={cn('font-extrabold tracking-[-0.05em] tabular-nums', exam.days === 0 ? 'text-6xl max-sm:text-3xl' : 'text-[6.5rem] max-sm:text-5xl xl:text-[length:clamp(2.5rem,calc(100cqh_-_5rem),6.5rem)]', 'leading-[0.9]')} style={{ color: '#b8860b' }}>
                {exam.days === null ? '–' : exam.days === 0 ? 'Today' : exam.days}
              </span>
              {exam.days !== null && <span className="mt-1 shrink-0 text-xl font-extrabold max-sm:text-sm">{exam.days === 0 ? 'exam day' : exam.days === 1 ? 'day left' : 'days left'}</span>}
              <span className="mt-1 line-clamp-2 shrink-0 text-[13px] leading-snug font-bold max-sm:text-[11px]" title={exam.title}>
                {exam.title}
              </span>
              {exam.date && <span className="mt-0.5 shrink-0 text-xs font-semibold opacity-70 max-sm:text-[11px]">{exam.date}</span>}
            </p>
            <Link href={exam.action.href} className={cn(btnDark, 'mt-2 w-full shrink-0 px-3 text-[13px] max-sm:min-h-9 max-sm:px-2 max-sm:text-xs max-sm:[&>.sym]:hidden')}>
              {exam.action.label} <Sym name="arrow_forward" className="text-[18px]" />
            </Link>
          </section>
        </div>

        {/* This week's papers, and the class chart */}
        <div
          className={cn('grid min-h-0 gap-3 max-sm:grid-cols-2 max-sm:gap-2.5 xl:grid-cols-[repeat(var(--n),minmax(0,1fr))_minmax(0,1.35fr)] xl:gap-4', tiles.length > 3 ? 'sm:grid-cols-2' : 'sm:grid-cols-3')}
          style={{ '--n': Math.max(1, tiles.length) } as React.CSSProperties}
        >
          {tiles.length === 0 ? (
            <section className={cn(card, 'flex items-center justify-center p-5 text-center text-sm font-semibold text-fg-2 max-sm:col-span-2 sm:col-span-full xl:col-span-1')}>{data.noTiles}</section>
          ) : (
            tiles.map((t) => <PaperTile key={t.kind} {...t} />)
          )}
          <section className={cn(card, 'flex min-h-40 flex-col gap-1.5 p-4 max-sm:col-span-2 max-sm:h-28 max-sm:min-h-0 max-sm:p-3 sm:col-span-full xl:col-span-1 xl:min-h-0', !chart.values.some((v) => v > 0) && 'max-sm:hidden')}>
            <CardTitle
              icon={<Sym name="trending_up" />}
              color={PC.em}
              title={chart.title}
              right={chart.badge && <span className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold" style={{ background: tint(PC.em, 12) }}>{chart.badge}</span>}
            />
            <p className="flex items-end gap-2">
              <span className="text-2xl leading-none font-extrabold tabular-nums">{chart.big}</span>
              <span className="text-xs font-semibold text-fg-2">{chart.caption}</span>
            </p>
            {chart.values.some((v) => v > 0) ? (
              <AreaChart values={chart.values} color={PC.em} label={`${chart.title}: ${chart.caption}`} className="min-h-0 flex-1" />
            ) : (
              <p className="flex flex-1 items-center justify-center text-center text-xs font-semibold text-fg-2">{chart.empty}</p>
            )}
          </section>
        </div>

        {/* News, and who is leading */}
        <div className="grid min-h-0 gap-3 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] xl:gap-4">
          <section className={cn(card, 'flex min-h-0 flex-col gap-2 overflow-hidden p-4')}>
            <CardTitle icon={<Sym name="campaign" />} color={PC.sky} title="PSC and current affairs" right={data.canPost && <TextLink href="/updates" color={PC.sky}><span className="inline-flex items-center gap-1">+ Post</span></TextLink>} />
            {/* Moves by itself and has no scrollbar; the soft fade at the foot says there is more. */}
            {news.length === 0 ? (
              <p className="flex flex-1 items-center justify-center text-sm font-semibold text-fg-2">News will appear here through the day.</p>
            ) : (
              <AutoScrollList className="grid max-h-72 min-h-0 flex-1 auto-rows-[2.25rem] grid-cols-[minmax(0,1fr)] content-start overflow-x-hidden overflow-y-auto overscroll-contain pb-5 [mask-image:linear-gradient(to_bottom,#000_calc(100%-1.5rem),transparent)] [scrollbar-width:none] max-sm:max-h-[6.75rem] xl:max-h-none [&::-webkit-scrollbar]:hidden">
                {news.map((n) => {
                  const color = n.tag === 'PSC' ? PC.sky : PC.rose
                  const body = (
                    <>
                      <span className="w-11 shrink-0 rounded-full py-0.5 text-center text-[11px] font-extrabold" style={{ background: tint(color, 14), color }}>
                        {n.tag}
                      </span>
                      <span className={cn('min-w-0 flex-1 truncate text-[13px] font-semibold', n.ml && 'ml')}>{n.title}</span>
                      {n.source && <span className="hidden max-w-44 shrink-0 truncate text-[11px] font-medium text-fg-2 sm:inline">{n.source}</span>}
                      <Sym name="arrow_outward" className={cn('shrink-0 text-[16px] text-fg-2 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5', !n.link && 'invisible')} />
                    </>
                  )
                  const row = 'flex h-full items-center gap-3 rounded-xl px-2'
                  return (
                    <li key={n.id} className="min-h-0">
                      {n.link ? (
                        <a href={n.link} target="_blank" rel="noreferrer" title={n.title} className={cn(row, 'group transition-colors hover:bg-[color-mix(in_srgb,currentColor_6%,transparent)] focus-visible:-outline-offset-2')}>
                          {body}
                        </a>
                      ) : (
                        <span title={n.title} className={row}>
                          {body}
                        </span>
                      )}
                    </li>
                  )
                })}
              </AutoScrollList>
            )}
          </section>
          {/* An empty board is left off a phone: the banner already says what to do. */}
          <section className={cn(card, 'flex min-h-44 flex-col gap-2 p-4 max-sm:min-h-36 max-sm:p-3 xl:min-h-0 xl:pr-16', podium.people.length === 0 && !podium.you && 'max-sm:hidden')}>
            <CardTitle icon={<Sym name="trophy" />} color={PC.tan} title={podium.title} right={<TextLink href={podium.href} color={PC.tanInk}>All</TextLink>} />
            {podium.people.length === 0 ? <p className="flex flex-1 items-center justify-center text-center text-sm font-semibold text-fg-2">{podium.empty}</p> : <Podium people={podium.people} />}
            {podium.you && (
              <p className="flex shrink-0 items-center gap-2 rounded-xl px-3 py-1.5 text-[13px] font-semibold" style={{ background: tint(PC.tan, 14) }}>
                <span className="font-extrabold tabular-nums">#{podium.you.rank}</span> You <MoveArrow move={podium.you.move} />
                <span className="ml-auto font-extrabold tabular-nums">{podium.you.value}</span>
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
