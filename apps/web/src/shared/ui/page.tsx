import type { ReactNode } from 'react'
import { cn } from '#/shared/lib/utils'

/** Hairline rows: put it on the `<ul>`; the `<li>`s carry only padding. */
export const rowsClass = 'divide-y divide-line border-y border-line'

export function Page({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className={cn('container-page py-8 md:py-12', className)}>{children}</div>
  )
}

export function PageHeader({
  title,
  meta,
  actions,
}: {
  title: ReactNode
  meta?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="flex flex-col gap-6 pb-8 md:flex-row md:items-end md:justify-between md:pb-12">
      <div className="flex min-w-0 flex-col gap-4">
        {meta ? (
          <div className="label-mono text-muted-foreground">{meta}</div>
        ) : null}
        <h1 className="type-title break-words">{title}</h1>
      </div>
      {actions ? <div className="flex flex-wrap gap-3">{actions}</div> : null}
    </header>
  )
}

export function Section({
  index,
  title,
  action,
  children,
}: {
  /** Sequential per page from 1. */
  index: number
  title: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="grid gap-y-6 py-8 md:py-12 lg:grid-cols-12 lg:gap-x-12">
      <div className="flex items-end justify-between gap-6 lg:col-span-3 lg:flex-col lg:items-start lg:justify-start">
        <h2 className="type-heading min-w-0">
          <span aria-hidden className="label-mono mb-2 block text-muted-foreground">
            {'// '}
            <span className="text-signal">{String(index).padStart(2, '0')}</span>
          </span>
          {title}
        </h2>
        {action}
      </div>
      <div className="min-w-0 lg:col-span-9">{children}</div>
    </section>
  )
}
