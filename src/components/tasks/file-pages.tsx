'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, X } from 'lucide-react'

export interface PageFile {
  id: string
  filename: string
  pageCount: number
}

const pageUrlFor = (base: string) => (fileId: string, n: number) => `${base}/${fileId}/pages/${n}`

/**
 * Handed-in pages as a grid of thumbnails. Tap one to see it full size. A student can take a
 * file back (`removable`) until the teacher has checked the paper.
 */
export function FilePages({ files, removable = false, large = false, base = '/api/tasks/files' }: { files: PageFile[]; removable?: boolean; large?: boolean; /** Where page images are served (task files by default). */ base?: string }) {
  const pageUrl = pageUrlFor(base)
  const pages = files.flatMap((f) => Array.from({ length: f.pageCount }, (_, p) => ({ file: f, p })))
  const [open, setOpen] = useState<number | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const router = useRouter()

  async function remove(fileId: string) {
    setRemoving(fileId)
    await fetch(`/api/tasks/files/${fileId}`, { method: 'DELETE' })
    setRemoving(null)
    router.refresh()
  }

  if (pages.length === 0) return null

  if (large) {
    // Staff review: every page full width, one under the other.
    return (
      <ol className="space-y-3">
        {pages.map(({ file, p }, i) => (
          <li key={`${file.id}-${p}`} className="overflow-hidden rounded-xl border border-border bg-muted/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pageUrl(file.id, p)} alt={`Page ${i + 1}`} loading="lazy" className="block h-auto w-full" />
          </li>
        ))}
      </ol>
    )
  }

  return (
    <>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {pages.map(({ file, p }, i) => (
          <li key={`${file.id}-${p}`} className="relative">
            <button type="button" onClick={() => setOpen(i)} className="block aspect-[3/4] w-full overflow-hidden rounded-xl border border-border bg-muted/40" aria-label={`Open page ${i + 1}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pageUrl(file.id, p)} alt="" loading="lazy" className="size-full object-cover" />
            </button>
            {removable && p === 0 && (
              <button
                type="button"
                onClick={() => remove(file.id)}
                disabled={removing === file.id}
                aria-label={`Remove ${file.filename}`}
                className="absolute top-1.5 right-1.5 flex size-7 items-center after:absolute after:-inset-1.5 justify-center rounded-full bg-white/95 text-[#1a1f2b] shadow ring-1 ring-border"
              >
                {removing === file.id ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <X className="size-3.5" aria-hidden />}
              </button>
            )}
            <span className="absolute bottom-1.5 left-1.5 rounded-md bg-white/90 px-1.5 text-[11px] font-semibold">{i + 1}</span>
          </li>
        ))}
      </ul>

      {open !== null && (
        <div role="dialog" aria-modal="true" aria-label={`Page ${open + 1}`} className="fixed inset-0 z-50 flex flex-col bg-[#1e3a8a]/95" onClick={() => setOpen(null)}>
          <div className="flex items-center justify-between p-3 text-sm font-semibold text-white">
            <span>
              Page {open + 1} of {pages.length}
            </span>
            <button type="button" className="flex size-10 items-center justify-center rounded-full bg-white/10" aria-label="Close">
              <X className="size-5" aria-hidden />
            </button>
          </div>
          <div className="flex-1 overflow-auto px-3 pb-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pageUrl(pages[open].file.id, pages[open].p)} alt={`Page ${open + 1}`} className="mx-auto h-auto max-w-full rounded-lg" />
          </div>
        </div>
      )}
    </>
  )
}
