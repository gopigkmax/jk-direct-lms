import * as React from 'react'
import { cn } from '@/lib/utils'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-11 w-full rounded-xl border-[1.5px] border-[#14153b]/30 bg-surface px-3 py-1 text-sm transition-colors placeholder:text-muted-foreground focus-visible:border-[#14153b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2757b8]/30 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
