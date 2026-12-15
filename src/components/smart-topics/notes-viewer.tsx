'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, ChevronLeft, ChevronRight, Expand, Loader2, Minus, Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { LanguageToggle, useStudyLanguage } from '@/components/study-language'
import { filesIn, languagesOf, type NoteLanguage } from '@/modules/mentorship/domain/note-language'

export interface ViewerFile {
  id: string
  filename: string
  pageCount: number
  /** The teacher's notes come in two sets ('en' | 'ml'); a file without one counts as English. */
  language?: string
}

/** The step the reader leads to once every page is read ("Key facts", "Quick check" …). */
export interface ReaderFinish {
  label: string
  onClick: () => void
  busy?: boolean
}

/** "Notes 01 - Ministry-o6591580.pdf" → "Notes 01 - Ministry": no extension, no upload code on the end. */
export function readableName(filename: string): string {
  const name = filename.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[-_ ](?=[a-z0-9]*\d)[a-z0-9]{6,12}$/i, '').trim()
  return name || filename
}

/** Seconds a page must be on screen before its dot shows it as read. Only a guide: nothing is locked behind it. */
export const PAGE_READ_SECONDS = 3
const MIN_ZOOM = 0.25
const MAX_ZOOM = 3
/** The zoom levels the buttons step through; below 100% shrinks a page so more of it fits on a laptop. */
const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3]
const stepZoom = (zoom: number, dir: 1 | -1) =>
  dir > 0 ? (ZOOM_STEPS.find((z) => z > zoom + 0.01) ?? MAX_ZOOM) : ([...ZOOM_STEPS].reverse().find((z) => z < zoom - 0.01) ?? MIN_ZOOM)

const pageSrc = (fileId: string, p: number) => `/api/smart-topics/files/${fileId}/pages/${p}`

// ── page images, fetched once per visit and shared by every view of the page ──

const bitmaps = new Map<string, Promise<ImageBitmap>>()

function loadBitmap(src: string): Promise<ImageBitmap> {
  let hit = bitmaps.get(src)
  if (!hit) {
    hit = fetch(src, { credentials: 'same-origin' })
      .then((res) => {
        if (!res.ok) throw new Error('bad status')
        return res.blob()
      })
      .then((blob) => createImageBitmap(blob))
    // A failed page may be tried again later.
    hit.catch(() => bitmaps.delete(src))
    bitmaps.set(src, hit)
  }
  return hit
}

/** Stamp the student's name across the page, tiled and slanted, so a shared screenshot is theirs. */
function stampName(ctx: CanvasRenderingContext2D, w: number, h: number, name: string) {
  const size = Math.max(18, Math.round(w / 24))
  ctx.save()
  // Faint and medium weight: still on every screenshot, but light enough not to tangle with small print.
  ctx.font = `500 ${size}px "Satoshi", "Manjari", sans-serif`
  ctx.fillStyle = 'rgba(27, 34, 51, 0.07)'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.translate(w / 2, h / 2)
  ctx.rotate(-Math.PI / 6)
  const stepX = ctx.measureText(name).width + size * 3
  const stepY = size * 4.2
  const reach = Math.hypot(w, h)
  let row = 0
  for (let y = -reach; y < reach; y += stepY, row += 1) {
    for (let x = -reach + (row % 2 ? stepX / 2 : 0); x < reach; x += stepX) ctx.fillText(name, x, y)
  }
  ctx.restore()
}

/** One page drawn on a canvas with the name over it. `zoom` widens it inside its scrolling frame.
 * `onReady` fires once the page has settled, loaded or not: a page that cannot load must never lock the day. */
function PageCanvas({ src, name, label, zoom, onReady }: { src: string; name: string; label: string; zoom: number; onReady?: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [loaded, setLoaded] = useState<{ src: string; state: 'ready' | 'error' } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const state = loaded?.src === src ? loaded.state : 'loading'
  const ready = useRef(onReady)
  useEffect(() => {
    ready.current = onReady
  }, [onReady])

  useEffect(() => {
    let live = true
    loadBitmap(src)
      .then((bitmap) => {
        const c = canvas.current
        if (!live || !c) return
        c.width = bitmap.width
        c.height = bitmap.height
        const ctx = c.getContext('2d')
        if (!ctx) throw new Error('no canvas')
        ctx.drawImage(bitmap, 0, 0)
        stampName(ctx, c.width, c.height, name)
        setLoaded({ src, state: 'ready' })
        ready.current?.()
      })
      .catch(() => {
        if (!live) return
        setLoaded({ src, state: 'error' })
        ready.current?.()
      })
    return () => {
      live = false
    }
  }, [src, name, attempt])

  return (
    <>
      <canvas ref={canvas} role="img" aria-label={label} style={{ width: `${zoom * 100}%` }} className={cn('mx-auto block h-auto max-w-none', state !== 'ready' && 'hidden')} />
      {state !== 'ready' && (
        <div className="flex aspect-[1/1.3] w-full flex-col items-center justify-center gap-2 text-sm text-[#606774]">
          {state === 'error' ? (
            <>
              <span>This page could not be loaded.</span>
              <button type="button" onClick={() => setAttempt((a) => a + 1)} className="pointer-events-auto rounded-full bg-night px-4 py-2 text-xs font-bold text-on-night">
                Try again
              </button>
            </>
          ) : (
            <>
              <Loader2 className="size-6 animate-spin text-[#1e3a8a]" aria-hidden />
              <span>Opening the page…</span>
            </>
          )}
        </div>
      )}
    </>
  )
}

/**
 * The scrolling frame a page sits in. Pinch (two fingers) or double-tap to zoom, drag to move around a
 * zoomed page, swipe left/right on an un-zoomed page to turn it. A single tap can open the full-screen view.
 */
function ZoomFrame({
  zoom,
  setZoom,
  onSwipe,
  onTap,
  className,
  frameRef,
  children,
}: {
  frameRef?: React.RefObject<HTMLDivElement | null>
  zoom: number
  setZoom: (z: number) => void
  onSwipe: (dir: 1 | -1) => void
  onTap?: () => void
  className?: string
  children: React.ReactNode
}) {
  const gesture = useRef<{ x: number; y: number; t: number; pinch: number | null; zoom: number; moved: boolean } | null>(null)
  const lastTap = useRef(0)

  const dist = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)

  return (
    <div
      ref={frameRef}
      // Contain the scroll only while zoomed in: at 100% the wheel and the finger must carry on to the page.
      className={cn('overflow-auto [touch-action:pan-x_pan-y]', zoom > 1 && 'overscroll-contain', className)}
      onTouchStart={(e) => {
        const t = e.touches
        gesture.current = { x: t[0].clientX, y: t[0].clientY, t: Date.now(), pinch: t.length === 2 ? dist(t) : null, zoom, moved: false }
      }}
      onTouchMove={(e) => {
        const g = gesture.current
        if (!g) return
        if (e.touches.length === 2) {
          if (g.pinch === null) g.pinch = dist(e.touches)
          g.moved = true
          setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, g.zoom * (dist(e.touches) / g.pinch))))
        } else if (Math.hypot(e.touches[0].clientX - g.x, e.touches[0].clientY - g.y) > 10) g.moved = true
      }}
      onTouchEnd={(e) => {
        const g = gesture.current
        if (!g || e.touches.length > 0) return
        gesture.current = null
        if (g.pinch !== null) return
        const dx = e.changedTouches[0].clientX - g.x
        const dy = e.changedTouches[0].clientY - g.y
        if (zoom <= 1.05 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) return onSwipe(dx < 0 ? 1 : -1)
        if (g.moved || Date.now() - g.t > 300) return
        const now = Date.now()
        if (now - lastTap.current < 320) {
          lastTap.current = 0
          setZoom(zoom > 1.05 ? 1 : 2)
          return
        }
        lastTap.current = now
        if (onTap) window.setTimeout(() => lastTap.current === now && onTap(), 330)
      }}
      onDoubleClick={() => setZoom(zoom > 1.05 ? 1 : 2)}
    >
      {children}
    </div>
  )
}

function ZoomButtons({ zoom, setZoom, dark }: { zoom: number; setZoom: (z: number) => void; dark?: boolean }) {
  const btn = cn('flex size-9 items-center justify-center rounded-full disabled:opacity-30', dark ? 'text-white hover:bg-white/10' : 'text-[#1a1f2b] hover:bg-[#e9eefa]')
  return (
    <div className={cn('flex items-center rounded-full p-0.5 shadow-sm', dark ? 'bg-white/10' : 'bg-white/95 ring-1 ring-[#e5e9f0] backdrop-blur')}>
      <button type="button" className={btn} onClick={() => setZoom(stepZoom(zoom, -1))} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out">
        <Minus className="size-4" aria-hidden />
      </button>
      <span className={cn('st-num w-11 text-center text-xs font-semibold', dark ? 'text-white' : 'text-[#1a1f2b]')}>{Math.round(zoom * 100)}%</span>
      <button type="button" className={btn} onClick={() => setZoom(stepZoom(zoom, 1))} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  )
}


/** Page dots: read pages filled, this page wide. */
function PageDots({ total, index, seen, onGo, dark }: { total: number; index: number; seen: Set<number>; onGo: (i: number) => void; dark?: boolean }) {
  if (total > 14) {
    return (
      <span className={cn('block h-1.5 w-full overflow-hidden rounded-full', dark ? 'bg-white/15' : 'bg-[#ebeef4]')}>
        <span className="block h-full rounded-full bg-[#1e3a8a] transition-all" style={{ width: `${(seen.size / total) * 100}%` }} />
      </span>
    )
  }
  return (
    <span className="flex items-center justify-center gap-1">
      {Array.from({ length: total }, (_, i) => (
        <button key={i} type="button" onClick={() => onGo(i)} aria-label={`Page ${i + 1}${seen.has(i) ? ', read' : ''}`} className="flex h-6 items-center px-0.5">
          <span
            className={cn(
              'block h-1.5 rounded-full transition-all',
              i === index ? 'w-5 bg-[#f2b705]' : seen.has(i) ? 'w-1.5 bg-[#1e3a8a]' : dark ? 'w-1.5 bg-white/25' : 'w-1.5 bg-[#d6ddec]',
            )}
          />
        </button>
      ))}
    </span>
  )
}

/** The bar under the page: back, where you are, and forward — the last page's forward is the next step. */
function PageBar({
  total,
  index,
  seen,
  go,
  finish,
  dark,
}: {
  total: number
  index: number
  seen: Set<number>
  go: (i: number) => void
  finish?: ReaderFinish
  dark?: boolean
}) {
  const last = index === total - 1
  const round = cn('flex size-12 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-30', dark ? 'bg-white/10 text-white' : 'bg-surface text-[#1a1f2b] shadow-soft')
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous page" className={round}>
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      <div className="min-w-0 flex-1 text-center">
        <p className={cn('text-[13px] font-semibold', dark ? 'text-white' : 'text-[#1a1f2b]')}>
          Page <span className="st-num">{index + 1}</span> of <span className="st-num">{total}</span>
        </p>
        <div className="mx-auto mt-1 max-w-[14rem]">
          <PageDots total={total} index={index} seen={seen} onGo={go} dark={dark} />
        </div>
      </div>
      {last && finish ? (
        <button
          type="button"
          onClick={() => {
            finish.onClick()
          }}
          disabled={finish.busy}
          className="st-start !h-12 shrink-0 !rounded-full !px-4 !text-sm sm:!px-5"
        >
          {finish.busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {finish.label}
          {!finish.busy && <ArrowRight className="size-4" aria-hidden />}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => go(index + 1)}
          disabled={last}
          aria-label="Next page"
          className={cn('flex h-12 shrink-0 items-center justify-center gap-1 rounded-full px-4 text-sm font-bold transition active:scale-95 disabled:opacity-30', 'bg-night text-on-night')}
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="size-5" aria-hidden />
        </button>
      )}
    </div>
  )
}

/**
 * View-only notes, ONE PAGE AT A TIME. The page fills the column; the bar with back, forward and the next
 * step stays pinned at the bottom of the screen, so nobody scrolls down to turn a page, and turning one
 * brings the new page in from its top. Pinch, double-tap or the zoom buttons make small print readable;
 * "Full screen" gives a phone the whole screen for one page. A page counts as read after a few seconds on
 * screen, and the next step opens once every page is read.
 *
 * There is no download button and no link to the file: each page is an image from a guarded route, drawn on
 * a canvas with the student's name tiled across it. Right-click, drag and print are off.
 */
export function NotesViewer({
  files,
  name,
  onReachedEnd,
  onFirstReady,
  finish,
  docked = false,
  alreadyRead = false,
}: {
  files: ViewerFile[]
  name: string
  onReachedEnd: () => void
  /** The first page is on screen (the study clock waits for this). */
  onFirstReady?: () => void
  /** The next step, offered on the last page once every page is read. */
  finish?: ReaderFinish
  /** Pin the page bar to the bottom of the screen (the day page); otherwise it sits under the page. */
  docked?: boolean
  /** Every page counts as read from the start (a saved day, or the facts already done). */
  alreadyRead?: boolean
}) {
  const [chosen, chooseLanguage] = useStudyLanguage()
  const languages = languagesOf(files)
  // A day with only one set shows it, whatever was picked on another day.
  const language = languages.includes(chosen) ? chosen : (languages[0] ?? 'en')
  const pages = filesIn(files, language).flatMap((f) => Array.from({ length: f.pageCount }, (_, p) => ({ file: f, p })))
  const total = pages.length
  const [at, setIndex] = useState(0)
  // Switching language keeps your page where the other set has it too.
  const index = Math.max(0, Math.min(at, total - 1))
  const [zoom, setZoom] = useState(1)
  // On a laptop or desktop a page at 100% fills the screen: start at 75% there (the buttons go down to 25%).
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (window.matchMedia('(min-width: 1024px)').matches) setZoom(0.75)
    })
    return () => cancelAnimationFrame(id)
  }, [])
  const [full, setFull] = useState(false)
  // Remembered by file and page, so each language keeps its own marks.
  const [seenPages, setSeen] = useState<Set<string>>(() => new Set())
  const [readyAt, setReadyAt] = useState<number | null>(null)
  const [started, setStarted] = useState(false)
  const pageKey = pages[index] ? `${pages[index].file.id}:${pages[index].p}` : ''
  const seen = new Set(pages.flatMap((pg, i) => (alreadyRead || seenPages.has(`${pg.file.id}:${pg.p}`) ? [i] : [])))
  const top = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const firstReady = useRef(false)
  const ended = useRef(false)

  // `go` and `onPageReady` are memoised by the React compiler.
  const go = (to: number) => {
    const next = Math.min(total - 1, Math.max(0, to))
    if (next === index) return
    setIndex(next)
    setReadyAt(null)
    // Start the new page at its top-left, and bring the reader's top into view.
    frame.current?.scrollTo({ top: 0, left: 0 })
    if (!full && top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // A page's dot turns "read" once it has been on screen for a few seconds.
  useEffect(() => {
    if (readyAt === null || seenPages.has(pageKey)) return
    const id = window.setTimeout(() => setSeen((s) => new Set(s).add(pageKey)), PAGE_READ_SECONDS * 1000)
    return () => window.clearTimeout(id)
  }, [readyAt, pageKey, seenPages])

  useEffect(() => {
    // Reaching the last page is enough: the dots show what was viewed, nothing is locked behind it.
    if (!ended.current && total > 0 && index === total - 1) {
      ended.current = true
      onReachedEnd()
    }
  }, [index, total, onReachedEnd])

  // Arrow keys turn the page; Escape leaves full screen.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest('input, textarea')) return
      // The notes stay mounted (hidden) on the later steps: keys are theirs only while they are on screen.
      if (!full && !top.current?.offsetParent) return
      if (e.key === 'ArrowRight') go(index + 1)
      if (e.key === 'ArrowLeft') go(index - 1)
      if (e.key === 'Escape') setFull(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Full screen owns the screen: no page scrolling behind it.
  useEffect(() => {
    if (!full) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [full])

  const onPageReady = () => {
    setReadyAt(Date.now())
    if (!firstReady.current) {
      firstReady.current = true
      setStarted(true)
      onFirstReady?.()
    }
  }

  // Once the first page is up, fetch the rest of this language, two at a time, so turning a page is instant.
  useEffect(() => {
    if (!started) return
    const rest = pages.map(({ file, p }) => pageSrc(file.id, p))
    const pull = async () => {
      for (let src = rest.shift(); src; src = rest.shift()) await loadBitmap(src).catch(() => {})
    }
    void pull()
    void pull()
    // The pages only change with the language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, language])

  const switchLanguage = (to: NoteLanguage) => {
    if (to === language) return
    chooseLanguage(to)
    setReadyAt(null)
    frame.current?.scrollTo({ top: 0, left: 0 })
  }

  const current = pages[index]
  if (!current) return null
  const src = pageSrc(current.file.id, current.p)
  const label = `${current.file.filename}, page ${current.p + 1}`
  const guard = {
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
  }

  const bar = <PageBar total={total} index={index} seen={seen} go={go} finish={finish} />

  return (
    <div ref={top} className="notes-viewer scroll-mt-32 select-none print:hidden [-webkit-touch-callout:none]" {...guard}>
      <div className="relative overflow-hidden rounded-3xl bg-surface shadow-[0_10px_30px_-18px_rgba(27,34,51,0.45)] shadow-soft">
        <ZoomFrame frameRef={full ? undefined : frame} zoom={zoom} setZoom={setZoom} onSwipe={(d) => go(index + d)} onTap={() => window.matchMedia('(max-width: 639px)').matches && setFull(true)}>
          {!full && <PageCanvas key={src} src={src} name={name} label={label} zoom={zoom} onReady={onPageReady} />}
        </ZoomFrame>
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2">
          <span className="pointer-events-auto">
            <ZoomButtons zoom={zoom} setZoom={setZoom} />
          </span>
          <span className="pointer-events-auto flex items-center gap-1.5">
            <LanguageToggle value={language} onChange={switchLanguage} label="Notes language" available={languages} />
            <button
              type="button"
              onClick={() => setFull(true)}
              aria-label="Full screen"
              className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-full bg-night px-3 text-xs font-bold whitespace-nowrap text-on-night shadow-md active:scale-95 sm:px-3.5"
            >
              <Expand className="size-4" aria-hidden /> <span className="hidden sm:inline">Full screen</span>
            </button>
          </span>
        </div>
      </div>

      {docked ? (
        <div className="sticky bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-20 mt-3 lg:bottom-3">
          <div className="rounded-[1.75rem] bg-white/95 p-1.5 shadow-[0_14px_34px_-14px_rgba(27,34,51,0.5)] ring-1 ring-[#e5e9f0] backdrop-blur">{bar}</div>
        </div>
      ) : (
        <div className="mt-3">{bar}</div>
      )}

      {full &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex flex-col bg-[#0a1a3f] text-white select-none [-webkit-touch-callout:none]" role="dialog" aria-modal="true" aria-label="Notes, full screen" {...guard}>
            <header className="flex items-center gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
              <button type="button" onClick={() => setFull(false)} aria-label="Close full screen" className="flex size-10 items-center justify-center rounded-full bg-white/10">
                <X className="size-5" aria-hidden />
              </button>
              <p className="min-w-0 flex-1 truncate text-sm font-bold">{readableName(current.file.filename)}</p>
              <LanguageToggle value={language} onChange={switchLanguage} label="Notes language" available={languages} dark />
              <ZoomButtons zoom={zoom} setZoom={setZoom} dark />
            </header>
            <ZoomFrame frameRef={frame} zoom={zoom} setZoom={setZoom} onSwipe={(d) => go(index + d)} className="min-h-0 flex-1 bg-[#e8ecf3]">
              <PageCanvas key={src} src={src} name={name} label={label} zoom={zoom} onReady={onPageReady} />
            </ZoomFrame>
            <footer className="px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <PageBar total={total} index={index} seen={seen} go={go} dark finish={finish && { ...finish, onClick: () => (setFull(false), finish.onClick()) }} />
              <p className="mt-1.5 text-center text-[11px] text-white/50">Pinch or double-tap to zoom · swipe to turn the page</p>
            </footer>
          </div>,
          document.body,
        )}
    </div>
  )
}
