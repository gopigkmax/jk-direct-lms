'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import {
  Buildings,
  CurrencyInr,
  Flask,
  GlobeHemisphereEast,
  Leaf as PhLeaf,
  MapPin as PhMapPin,
  Medal,
  Newspaper as PhNewspaper,
  Trophy as PhTrophy,
} from '@phosphor-icons/react/dist/ssr'
import type { Icon as PhosphorIcon } from '@phosphor-icons/react'
import { duo, type AppIcon } from '@/components/icons'
import { StickerIcon, type StickerTone } from '@/components/sticker-icon'
import { cn } from '@/lib/utils'

const Award = duo(Medal)
const Building2 = duo(Buildings)
const FlaskConical = duo(Flask)
const Globe2 = duo(GlobeHemisphereEast)
const IndianRupee = duo(CurrencyInr)
const Leaf = duo(PhLeaf)
const MapPin = duo(PhMapPin)
const Newspaper = duo(PhNewspaper)
const Trophy = duo(PhTrophy)
type LucideIcon = AppIcon

/** Each topic's sticker in the story list: its picture and colour. */
const STICKER: Record<string, [PhosphorIcon, StickerTone]> = {
  Kerala: [PhMapPin, 'green'],
  National: [Buildings, 'blue'],
  International: [GlobeHemisphereEast, 'teal'],
  Science: [Flask, 'violet'],
  Economy: [CurrencyInr, 'amber'],
  Sports: [PhTrophy, 'gold'],
  Awards: [Medal, 'pink'],
  Environment: [PhLeaf, 'green'],
}
const stickerFor = (c: string): [PhosphorIcon, StickerTone] => STICKER[c] ?? [PhNewspaper, 'blue']

export interface DeskStory {
  id: string
  category: string
  title: string
  summary: string | null
  link: string | null
  /** "12m", "3h" … worked out on the server so it never differs from the first render. */
  age: string
}

/** Each topic has its own picture: an icon on a gradient that ends in the app's ink. */
const LOOK: Record<string, { Icon: LucideIcon; from: string }> = {
  Kerala: { Icon: MapPin, from: '#16825d' },
  National: { Icon: Building2, from: '#2757b8' },
  International: { Icon: Globe2, from: '#0e7490' },
  Science: { Icon: FlaskConical, from: '#6a46c8' },
  Economy: { Icon: IndianRupee, from: '#b45309' },
  Sports: { Icon: Trophy, from: '#d98a00' },
  Awards: { Icon: Award, from: '#a21caf' },
  Environment: { Icon: Leaf, from: '#4d7c0f' },
}
const look = (c: string) => LOOK[c] ?? { Icon: Newspaper, from: '#2757b8' }

function Art({ category, className }: { category: string; className?: string }) {
  const { Icon, from } = look(category)
  return (
    <div className={cn('relative overflow-hidden', className)} style={{ background: `linear-gradient(135deg, ${from}, #14153b 85%)` }}>
      <Icon className="absolute -right-3 -bottom-4 size-28 text-white/[0.16]" weight="thin" />
      <span className="absolute top-3 left-3 rounded-full bg-[#f2b705] px-2.5 py-0.5 text-[10.5px] font-extrabold tracking-wide text-[#14153b] uppercase">{category}</span>
    </div>
  )
}

function Headline({ s, big = false }: { s: DeskStory; big?: boolean }) {
  const body = <span className={cn('serif block leading-snug font-semibold', big ? 'text-[19px] sm:text-2xl' : 'text-[15px]')}>{s.title}</span>
  return s.link ? (
    <a href={s.link} target="_blank" rel="noopener noreferrer" className="group/l inline hover:underline">
      {body}
    </a>
  ) : (
    body
  )
}

/**
 * Current affairs as a live desk. On a phone: one story at a time, turning every few seconds, with dots.
 * On a wide screen: topic filters, the featured story on the left (still turning) and the rest as a grid.
 */
export function LiveDesk({ stories }: { stories: DeskStory[] }) {
  const topics = useMemo(() => ['All', ...Array.from(new Set(stories.map((s) => s.category)))], [stories])
  const [topic, setTopic] = useState('All')
  const shown = topic === 'All' ? stories : stories.filter((s) => s.category === topic)
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const featured = shown.length ? shown[i % shown.length] : null

  useEffect(() => {
    if (paused || shown.length < 2) return
    const t = setInterval(() => setI((n) => n + 1), 5000)
    return () => clearInterval(t)
  }, [paused, shown.length])

  return (
    <section onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <h2 className="serif text-xl font-semibold sm:text-2xl">The live desk</h2>
        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold tracking-[0.12em] text-[#e0533d]">
          <span className="live-dot" aria-hidden /> LIVE
        </span>
      </div>

      {stories.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-[#d8cfb6] bg-white/60 p-6 text-center text-sm text-muted-foreground">Current affairs will appear here as they are posted.</div>
      ) : (
        <>
          {topics.length > 2 && (
            <div className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Topics">
              {topics.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={t === topic}
                  onClick={() => {
                    setTopic(t)
                    setI(0)
                  }}
                  className={cn(
                    'h-8 shrink-0 rounded-full px-3.5 text-xs font-bold transition',
                    t === topic ? 'bg-[#14153b] text-white' : 'bg-white text-muted-foreground ring-1 ring-[#ece6d6] hover:text-foreground',
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-5">
            {featured && (
              <article className="overflow-hidden rounded-[22px] bg-[#14153b] text-white shadow-[0_14px_30px_-18px_rgba(20,21,59,0.7)] lg:col-span-3">
                <Art category={featured.category} className="h-28 sm:h-36 lg:h-44" />
                <div className="p-4 sm:p-5">
                  <Headline s={featured} big />
                  {featured.summary && <p className="mt-2 line-clamp-2 hidden text-sm leading-relaxed text-white/70 sm:block lg:line-clamp-3">{featured.summary}</p>}
                  <p className="mt-2.5 flex items-center gap-2 text-[11px] text-white/55">
                    {featured.age} ago
                    {featured.link && (
                      <a href={featured.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-[#f2b705]">
                        Source <ArrowUpRight className="size-3" aria-hidden />
                      </a>
                    )}
                  </p>
                </div>
              </article>
            )}

            {/* Wide screens: the other stories beside the featured one. */}
            <ul className="hidden content-start gap-3 lg:col-span-2 lg:grid">
              {shown
                .filter((s) => s.id !== featured?.id)
                .slice(0, 4)
                .map((s) => {
                  const { from } = look(s.category)
                  return (
                    <li key={s.id}>
                      <button type="button" onClick={() => setI(shown.indexOf(s))} className="flex w-full items-start gap-3 rounded-2xl bg-white p-3 text-left ring-1 ring-[#ece6d6] transition hover:ring-[#14153b]/25">
                        <StickerIcon icon={stickerFor(s.category)[0]} tone={stickerFor(s.category)[1]} className="size-10" />
                        <span className="min-w-0">
                          <span className="block text-[10.5px] font-extrabold tracking-wide uppercase" style={{ color: from }}>
                            {s.category} · {s.age}
                          </span>
                          <span className="serif mt-0.5 line-clamp-2 block text-[14px] leading-snug font-semibold">{s.title}</span>
                        </span>
                      </button>
                    </li>
                  )
                })}
            </ul>
          </div>

          {shown.length > 1 && (
            <div className="mt-2.5 flex justify-center gap-1.5 lg:hidden" aria-hidden>
              {shown.slice(0, 8).map((s, k) => (
                <i key={s.id} className={cn('h-1.5 rounded-full transition-all', k === i % shown.length ? 'w-5 bg-[#14153b]' : 'w-1.5 bg-[#cfc8b4]')} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}
