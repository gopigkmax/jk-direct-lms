'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ComboOption {
  value: string
  label: string
  /** A second, quieter line (an email). Also searched. */
  hint?: string
}

/**
 * The app's own dropdown: a text box you can type in (to filter, or to enter a value that is not listed when
 * `allowCustom`) with an arrow that opens a styled list. Replaces the browser's native <select> look.
 */
export function Combobox({
  options,
  value,
  onChange,
  placeholder,
  ariaLabel,
  allowCustom = false,
  type = 'text',
  emptyText = 'Nothing to pick',
  className,
}: {
  options: ComboOption[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel: string
  allowCustom?: boolean
  type?: 'text' | 'email'
  emptyText?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLUListElement>(null)
  const listId = useId()

  const shown = useMemo(() => {
    const q = value.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q) || o.value.toLowerCase().includes(q))
  }, [options, value])

  useEffect(() => {
    if (!open) return
    popup.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  function pick(o: ComboOption) {
    onChange(o.value)
    setOpen(false)
  }

  return (
    <div ref={root} className={cn('relative', className)}>
      <div className="flex items-center rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface focus-within:border-[#14153b] focus-within:ring-2 focus-within:ring-[#2757b8]/30">
        <Search className="ml-3 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <input
          type={type}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={ariaLabel}
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setOpen(true)
              setActive((a) => Math.min(a + 1, Math.max(0, shown.length - 1)))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter' && open && shown[active]) {
              e.preventDefault()
              pick(shown[active])
            } else if (e.key === 'Escape') setOpen(false)
          }}
          className="h-11 min-w-0 flex-1 bg-transparent px-2.5 text-sm outline-none"
        />
        <button type="button" tabIndex={-1} aria-label="Show the list" onClick={() => setOpen((o) => !o)} className="flex size-11 shrink-0 items-center justify-center text-muted-foreground">
          <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
      </div>
      {open && (
        <ul ref={popup} id={listId} role="listbox" className="scroll-mb-28 absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto rounded-2xl border border-border bg-surface p-1.5 shadow-[0_18px_40px_-16px_rgba(20,21,59,0.35)]">
          {shown.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">{allowCustom && value.trim() ? 'No one added with that name. You can still use what you typed.' : emptyText}</li>
          ) : (
            shown.map((o, i) => (
              <li key={o.value} role="option" aria-selected={o.value === value}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o)}
                  className={cn('flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left', i === active && 'bg-[#eef2fb]')}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{o.label}</span>
                    {o.hint && <span className="block truncate text-xs text-muted-foreground">{o.hint}</span>}
                  </span>
                  {o.value === value && <Check className="size-4 shrink-0 text-[#2757b8]" aria-hidden />}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
