'use client'

/**
 * A note's answer, drawn from its Markdown: short paragraphs, bold, lists, small tables,
 * links to the app's own pages. No raw HTML (react-markdown never renders it). A long
 * answer folds after about ten lines, with "Show all".
 */

import { useLayoutEffect, useRef, useState } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import Link from 'next/link'
import { isAppPath, notePreview } from './note-text'

const FOLD_PX = 220

const components: Components = {
  p: ({ children }) => <p className="my-1.5 first:mt-0 last:mb-0">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  ul: ({ children }) => <ul className="my-1.5 list-disc space-y-0.5 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-1.5 list-decimal space-y-0.5 pl-5">{children}</ol>,
  li: ({ children }) => <li className="pl-0.5">{children}</li>,
  h1: ({ children }) => <p className="mb-0.5 mt-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>,
  h2: ({ children }) => <p className="mb-0.5 mt-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>,
  h3: ({ children }) => <p className="mb-0.5 mt-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>,
  h4: ({ children }) => <p className="mb-0.5 mt-2.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>,
  blockquote: ({ children }) => <blockquote className="my-1.5 border-l-2 border-border pl-2.5 text-muted-foreground">{children}</blockquote>,
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-xs tabular-nums">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-border px-1.5 py-1 text-left font-medium text-muted-foreground">{children}</th>,
  td: ({ children }) => <td className="border-b border-border/60 px-1.5 py-1 align-top">{children}</td>,
  code: ({ children }) => <code className="rounded bg-muted px-1 text-[12px]">{children}</code>,
  hr: () => <hr className="my-2 border-border" />,
  img: () => null,
  a: ({ href, children }) =>
    isAppPath(href) ? (
      <Link href={href} className="text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary">
        {children}
      </Link>
    ) : (
      <span>{children}</span>
    ),
}

export function NoteBody({ body }: { body: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [tall, setTall] = useState(false)
  const [open, setOpen] = useState(false)

  useLayoutEffect(() => {
    const el = ref.current
    if (el) setTall(el.scrollHeight > FOLD_PX + 40)
  }, [body])

  return (
    <div className="text-[13px] leading-relaxed text-foreground/80">
      <div ref={ref} className="relative overflow-hidden" style={tall && !open ? { maxHeight: FOLD_PX } : undefined}>
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
          {body}
        </ReactMarkdown>
        {tall && !open && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-card" />}
      </div>
      {tall && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-xs font-medium text-primary hover:underline">
          {open ? 'Show less' : 'Show all'}
        </button>
      )}
    </div>
  )
}

/** The answer in one or two plain lines, for the strip and compact cards. */
export function NotePreview({ body }: { body: string }) {
  return <p className="line-clamp-2 text-xs text-muted-foreground">{notePreview(body)}</p>
}
