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
  title,
  action,
  children,
}: {
  title: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-6 py-8 md:py-12">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-3">
        <h2 className="type-heading min-w-0">{title}</h2>
        {action}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}
