import { m } from '@learnia/i18n/messages'
import type { ComponentProps, ReactNode } from 'react'
import { errorMessage } from '#/shared/api/client'
import { cn } from '#/shared/lib/utils'
import { Button } from './button'

/** Always shows its numbers next to the bar. */
export function Progress({
  value,
  max,
  label,
  className,
}: {
  value: number
  max: number
  /** Accessible name, e.g. the course title. */
  label: string
  className?: string
}) {
  const ratio = max > 0 ? Math.min(value / max, 1) : 0
  return (
    <div className={cn('flex items-center gap-4', className)}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuenow={value}
        aria-valuemax={max}
        className="h-px flex-1 bg-line-strong"
      >
        <div
          className="h-full origin-left animate-fill bg-signal"
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      <span aria-hidden className="label-mono text-muted-foreground tabular-nums">
        {value} / {max}
      </span>
    </div>
  )
}

/** Wrap a group of skeletons in an element with `aria-busy`. */
export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      aria-hidden
      className={cn('animate-pulse bg-surface', className)}
      {...props}
    />
  )
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: ReactNode
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-start gap-4 border-y border-line py-10">
      <p className="type-heading-sm">{title}</p>
      {children ? (
        <div className="max-w-prose text-base text-muted-foreground">{children}</div>
      ) : null}
      {action}
    </div>
  )
}

export function InlineError({
  error,
  children,
  onRetry,
}: {
  /** Anything thrown by `api`; translated here. Or pass text as children. */
  error?: unknown
  children?: ReactNode
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-destructive"
    >
      <span>{children ?? errorMessage(error)}</span>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {m.common_retry()}
        </Button>
      ) : null}
    </div>
  )
}
