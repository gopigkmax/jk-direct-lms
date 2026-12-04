'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { Exam, Newspaper } from '@phosphor-icons/react/dist/ssr'
import { cn } from '@/lib/utils'

export interface CarouselStory {
  id: string
  category: string
  title: string
  summary: string | null
  /** The story's own page — null when the source does not allow deep links. */
  link: string | null
  /** "12m", "3h" … worked out on the server so it never differs from the first render. */
  age: string
  /** Credited under the story ("Kerala PSC"); null for posts typed in by staff. */
  source: string | null
}

const TURN_MS = 6000
const ICONS = { psc: Exam, affairs: Newspaper } as const

/**
 * A live news box: a photo (or a tinted pattern) behind a dark wash, a header with the title and a
 * LIVE badge, and the stories sliding sideways one at a time — on their own every few seconds,
 * paused while hovered or touched, with arrows, dots and swipe. Each story names its source.
 */
export function NewsCarousel({
  title,
  kind,
  stories,
  image,
  tint,
  malayalam = false,
  empty,
  imageCredit,
  className,
}: {
  /** The photo's author and licence, shown small in the corner (required by CC licences). */
  imageCredit?: { text: string; href: string }
  className?: string
  title: string
  /** Picks the icon: PSC news or current affairs. */
  kind: keyof typeof ICONS
  stories: CarouselStory[]
  /** A photo under /public, e.g. "/home/psc-exam.jpg"; without one the box shows a tinted pattern. */
  image: string | null
  /** The wash colour, e.g. "#14153b". */
  tint: string
  /** PSC news is in Malayalam: use the Malayalam font for the text. */
  malayalam?: boolean
  empty: string
}) {
  const Icon = ICONS[kind]
  const track = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = stories.length

  const go = useCallback(
    (i: number) => {
      const el = track.current
      if (!el || count === 0) return
      const next = (i + count) % count
      el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
      setIndex(next)
    },
    [count],
  )

  // Turn on its own unless paused, hidden, or the reader prefers less motion.
  useEffect(() => {
    if (paused || count < 2) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') go(index + 1)
    }, TURN_MS)
    return () => clearInterval(t)
  }, [paused, count, index, go])

  // A swipe moves the track by itself: follow it.
  const onScroll = () => {
    const el = track.current
    if (!el) return
    const i = Math.round(el.scrollLeft / el.clientWidth)
    if (i !== index) setIndex(i)
  }

  const arrow = 'flex size-8 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20'

  return (
    <section
      className={cn('relative isolate flex min-h-[15rem] flex-col sm:min-h-[18rem] overflow-hidden rounded-3xl text-white shadow-[0_20px_44px_-26px_rgba(20,21,59,0.9)]', className)}
      style={{ backgroundColor: tint }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {/* Background: the photo, or a soft pattern with the section's icon. */}
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- a decorative full-bleed backdrop, sized by CSS
        <img src={image} alt="" className="absolute inset-0 -z-20 size-full object-cover" />
      ) : (
        <div className="absolute inset-0 -z-20 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.09)_1px,transparent_0)] [background-size:18px_18px]" aria-hidden>
          <Icon weight="duotone" className="absolute -right-6 -bottom-8 size-48 text-white/[0.08]" />
        </div>
      )}
      {/* With a photo, the wash is lighter at the top so the picture shows, and solid behind the text. */}
      <div
        className="absolute inset-0 -z-10"
        style={{ background: image ? `linear-gradient(180deg, ${tint}66 0%, ${tint}b3 40%, ${tint}f2 75%, ${tint} 100%)` : `linear-gradient(180deg, ${tint}cc 0%, ${tint}e6 45%, ${tint} 100%)` }}
        aria-hidden
      />
      {image && imageCredit && (
        <a href={imageCredit.href} target="_blank" rel="noopener noreferrer" className="absolute top-1.5 right-3 z-10 text-[9px] text-white/50 hover:text-white/80 hover:underline">
          Photo: {imageCredit.text}
        </a>
      )}

      <header className="flex items-center gap-2.5 px-5 pt-4 sm:px-6 sm:pt-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/20">
          <Icon weight="fill" className="size-5 text-[#f2b705]" />
        </span>
        <h2 className="min-w-0 flex-1 truncate text-lg font-extrabold tracking-tight">{title}</h2>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#e0533d] px-2.5 py-1 text-[10px] font-extrabold tracking-[0.12em]">
          <span className="live-dot !bg-white" aria-hidden /> LIVE
        </span>
      </header>

      {count === 0 ? (
        <p className="flex flex-1 items-center px-5 py-6 text-sm text-white/70 sm:px-6">{empty}</p>
      ) : (
        <>
          <div
            ref={track}
            onScroll={onScroll}
            className="flex flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-roledescription="carousel"
            aria-label={title}
          >
            {stories.map((s, k) => (
              <article key={s.id} className="flex w-full shrink-0 snap-start flex-col px-5 pt-4 pb-3 sm:px-6" aria-roledescription="slide" aria-label={`${k + 1} of ${count}`} aria-hidden={k !== index}>
                <p className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-white/70">
                  <span className="rounded-md bg-[#f2b705] px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-[#14153b] uppercase">{s.category}</span>
                  {s.age} ago
                </p>
                <h3 className={cn('mt-2.5 line-clamp-3 text-[19px] leading-snug font-bold sm:text-xl', malayalam ? 'ml' : 'serif font-semibold')}>{s.title}</h3>
                {s.summary && <p className={cn('mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-white/75', malayalam && 'ml')}>{s.summary}</p>}
                <p className="mt-auto flex items-center gap-3 pt-3 text-[11px] text-white/60">
                  {s.source && <span>Source: {s.source}</span>}
                  {s.link && (
                    <a href={s.link} target="_blank" rel="noopener noreferrer" tabIndex={k === index ? 0 : -1} className="inline-flex items-center gap-0.5 font-bold text-[#f2b705] hover:underline">
                      Read more <ArrowUpRight className="size-3" aria-hidden />
                    </a>
                  )}
                </p>
              </article>
            ))}
          </div>

          <footer className="flex items-center gap-3 px-5 pb-4 sm:px-6 sm:pb-5">
            <div className="flex flex-1 flex-wrap gap-1.5">
              {stories.slice(0, 12).map((s, k) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => go(k)}
                  aria-label={`Story ${k + 1}`}
                  aria-current={k === index}
                  className={cn('h-1.5 rounded-full transition-all', k === index ? 'w-6 bg-[#f2b705]' : 'w-1.5 bg-white/35 hover:bg-white/60')}
                />
              ))}
            </div>
            {count > 1 && (
              <div className="flex shrink-0 gap-1.5">
                <button type="button" className={arrow} onClick={() => go(index - 1)} aria-label="Previous story">
                  <ChevronLeft className="size-4" />
                </button>
                <button type="button" className={arrow} onClick={() => go(index + 1)} aria-label="Next story">
                  <ChevronRight className="size-4" />
                </button>
              </div>
            )}
          </footer>
        </>
      )}
    </section>
  )
}
