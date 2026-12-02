import type { ComponentProps } from 'react'
import { cn } from '#/shared/lib/utils'

export const controlClass =
  'w-full border border-line-strong bg-surface px-4 text-base text-ink transition-colors placeholder:text-muted-foreground hover:border-faint focus-visible:border-signal focus-visible:outline-none disabled:opacity-50 aria-invalid:border-destructive'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(controlClass, 'h-12', className)} {...props} />
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(controlClass, 'field-sizing-content min-h-28 py-3', className)}
      {...props}
    />
  )
}
