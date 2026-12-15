'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SelectOption {
  value: string
  label: string
  /** A small heading shown above the first option of each group. */
  group?: string
}

/** The app's own dropdown (replaces the browser's native <select>): a button that opens a styled list. */
export function Select({
  options,
  value,
  onChange,
  ariaLabel,
  placeholder = 'Choose',
  disabled,
  compact,
  className,
  triggerClassName,
}: {
  options: SelectOption[]
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  placeholder?: string
  disabled?: boolean
  /** A smaller trigger, for a row of controls. */
  compact?: boolean
  className?: string
  /** Extra classes for the button itself (e.g. colours on a dark bar). */
  triggerClassName?: string
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const popup = useRef<HTMLUListElement>(null)
  const current = options.find((o) => o.value === value)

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

  return (
    <div ref={root} className={cn('relative', className)}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex w-full items-center gap-2 rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface text-left outline-none focus-visible:border-[#14153b] focus-visible:ring-2 focus-visible:ring-[#2757b8]/30 disabled:opacity-60',
          compact ? 'h-9 px-3 text-xs font-semibold' : 'h-11 px-3 text-sm',
          triggerClassName,
        )}
      >
        <span className={cn('min-w-0 flex-1 truncate', !current && 'text-muted-foreground')}>{current?.label ?? placeholder}</span>
        <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ul ref={popup} role="listbox" aria-label={ariaLabel} className="scroll-mb-28 absolute inset-x-0 top-full z-30 mt-1.5 max-h-64 min-w-40 text-foreground overflow-y-auto rounded-2xl border border-border bg-surface p-1.5 shadow-[0_18px_40px_-16px_rgba(20,21,59,0.35)]">
          {options.map((o, i) => (
            <li key={o.value} role="option" aria-selected={o.value === value}>
              {o.group && o.group !== options[i - 1]?.group && <span className="block px-3 pt-2 pb-1 text-[11px] font-bold tracking-wide text-muted-foreground uppercase">{o.group}</span>}
              <button
                type="button"
                onClick={() => {
                  onChange(o.value)
                  setOpen(false)
                }}
                className={cn('flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-[#eef2fb]', o.value === value && 'bg-[#eef2fb] font-bold')}
              >
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.value === value && <Check className="size-4 shrink-0 text-[#2757b8]" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
