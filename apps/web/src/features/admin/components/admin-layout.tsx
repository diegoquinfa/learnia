import { m } from '@learnia/i18n/messages'
import { Link, linkOptions } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { cn } from '#/shared/lib/utils'
import { Skeleton } from '#/shared/ui/feedback'
import { Page, PageHeader, rowsClass } from '#/shared/ui/page'

/** Header and tabs shared by the three admin pages. */
export function AdminLayout({
  title,
  actions,
  children,
}: {
  title: string
  actions?: ReactNode
  children: ReactNode
}) {
  const links = [
    {
      link: linkOptions({ to: '/admin', activeOptions: { exact: true } }),
      label: m.admin_instance_title(),
    },
    { link: linkOptions({ to: '/admin/users' }), label: m.common_users() },
    { link: linkOptions({ to: '/admin/invites' }), label: m.common_invites() },
    { link: linkOptions({ to: '/admin/analytics' }), label: m.analytics_tab() },
  ]
  return (
    <Page>
      <PageHeader title={title} meta={m.common_nav_admin()} actions={actions} />
      <nav aria-label={m.admin_nav_label()} className="flex gap-6 border-b border-line md:gap-8">
        {links.map(({ link, label }) => (
          <Link
            key={link.to}
            {...link}
            className="label-mono -mb-px flex min-h-11 items-center border-b border-transparent text-muted-foreground transition-colors hover:text-ink aria-[current=page]:border-signal aria-[current=page]:text-ink"
          >
            {label}
          </Link>
        ))}
      </nav>
      {children}
    </Page>
  )
}

export function AdminRowsPending({
  title,
  actions,
  children,
  rowClass,
}: {
  title: string
  actions?: ReactNode
  /** Whatever the page shows above its rows. */
  children?: ReactNode
  rowClass?: string
}) {
  return (
    <AdminLayout title={title} actions={actions}>
      <div aria-busy className="flex flex-col gap-8 py-8 md:py-12">
        <span className="sr-only">{m.common_loading()}</span>
        {children}
        <div className={rowsClass}>
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className={cn('flex items-center justify-between gap-6 py-5', rowClass)}>
              <Skeleton className="h-10 w-1/2" />
              <Skeleton className="h-10 w-24" />
            </div>
          ))}
        </div>
      </div>
    </AdminLayout>
  )
}
