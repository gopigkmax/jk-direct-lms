'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'

export interface ViewerFile {
  id: string
  filename: string
  pageCount: number
}

/** Stamp the student's name across the page, tiled and slanted, so a shared screenshot is theirs. */
function stampName(ctx: CanvasRenderingContext2D, w: number, h: number, name: string) {
  const size = Math.max(18, Math.round(w / 24))
  ctx.save()
  // Faint and medium weight: still on every screenshot, but light enough not to tangle with small print.
  ctx.font = `500 ${size}px "Satoshi", "Manjari", sans-serif`
  ctx.fillStyle = 'rgba(20, 21, 59, 0.07)'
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

function PageCanvas({ src, name, label, onSeen }: { src: string; name: string; label: string; onSeen: () => void }) {
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const started = useRef(false)

  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && !started.current) {
            started.current = true
            setState('loading')
            void load()
          }
          if (e.isIntersecting && e.intersectionRatio > 0.25) onSeen()
        }
      },
      { rootMargin: '600px 0px', threshold: [0, 0.25] },
    )
    io.observe(el)
    return () => io.disconnect()

    async function load() {
      try {
        const res = await fetch(src, { credentials: 'same-origin' })
        if (!res.ok) throw new Error('bad status')
        const bitmap = await createImageBitmap(await res.blob())
        const c = canvas.current
        if (!c) return
        c.width = bitmap.width
        c.height = bitmap.height
        const ctx = c.getContext('2d')
        if (!ctx) throw new Error('no canvas')
        ctx.drawImage(bitmap, 0, 0)
        stampName(ctx, c.width, c.height, name)
        setState('ready')
      } catch {
        setState('error')
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, name])

  return (
    <div ref={wrap} className="relative min-h-72 overflow-hidden rounded-xl border-[1.5px] border-[#14153b]/20 bg-white">
      <canvas ref={canvas} role="img" aria-label={label} className={state === 'ready' ? 'block h-auto w-full' : 'hidden'} />
      {state !== 'ready' && (
        <div className="flex min-h-72 items-center justify-center text-sm text-muted-foreground">
          {state === 'error' ? 'This page could not be loaded.' : <Loader2 className="size-5 animate-spin" aria-label="Loading page" />}
        </div>
      )}
    </div>
  )
}

/**
 * View-only handwritten notes, ONE PAGE AT A TIME (no long scroll): arrows, the keyboard and a swipe move
 * between pages. There is no download button and no link to the file: each page is an image from a guarded
 * route, drawn on a canvas with the student's name tiled across it. Right-click, drag and print are off.
 * Reaching the last page is what unlocks the next step.
 */
export function NotesViewer({ files, name, onReachedEnd }: { files: ViewerFile[]; name: string; onReachedEnd: () => void }) {
  const pages = files.flatMap((f) => Array.from({ length: f.pageCount }, (_, p) => ({ file: f, p })))
  const total = pages.length
  const [index, setIndex] = useState(0)
  const seen = useRef(new Set<number>())
  const touchStart = useRef<number | null>(null)
  const [viewed, setViewed] = useState(0)

  const go = useCallback((to: number) => setIndex((i) => Math.min(total - 1, Math.max(0, typeof to === 'number' ? to : i))), [total])

  function markSeen(i: number) {
    if (seen.current.has(i)) return
    seen.current.add(i)
    setViewed(seen.current.size)
    if (i === total - 1) onReachedEnd()
  }

  // Arrow keys turn the page; the next page is fetched ahead so turning feels instant.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(index + 1)
      if (e.key === 'ArrowLeft') go(index - 1)
    }
    window.addEventListener('keydown', onKey)
    const next = pages[index + 1]
    if (next) void fetch(`/api/smart-topics/files/${next.file.id}/pages/${next.p}`, { credentials: 'same-origin' }).catch(() => {})
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, go])

  const current = pages[index]
  if (!current) return null
  return (
    <div
      className="notes-viewer select-none print:hidden [-webkit-touch-callout:none]"
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      onTouchStart={(e) => (touchStart.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchStart.current === null) return
        const dx = e.changedTouches[0].clientX - touchStart.current
        touchStart.current = null
        if (Math.abs(dx) > 60) go(dx < 0 ? index + 1 : index - 1)
      }}
    >
      <PageCanvas
        key={`${current.file.id}-${current.p}`}
        src={`/api/smart-topics/files/${current.file.id}/pages/${current.p}`}
        name={name}
        label={`${current.file.filename}, page ${current.p + 1}`}
        onSeen={() => markSeen(index)}
      />
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous page" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#14153b] bg-white text-[#14153b] disabled:opacity-30">
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="text-sm font-bold">
            Page {index + 1} of {total}
          </p>
          <div className="mx-auto mt-1.5 h-1.5 max-w-xs overflow-hidden rounded-full bg-border" aria-hidden>
            <div className="h-full rounded-full bg-[#2757b8] transition-all" style={{ width: `${total ? (viewed / total) * 100 : 0}%` }} />
          </div>
        </div>
        <button type="button" onClick={() => go(index + 1)} disabled={index === total - 1} aria-label="Next page" className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground text-background disabled:opacity-30">
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  )
}
