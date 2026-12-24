import { m } from '@learnia/i18n/messages'
import { Link, useLocation } from '@tanstack/react-router'
import type { Me } from '../auth/session'
import { cn } from '../lib/utils'
import { Tooltip } from '../ui/tooltip'
import { Lockup } from './lockup'
import { navItems } from './nav'

export function Rail({ me, open }: { me: Me; open: boolean }) {
  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-canvas xl:flex',
        open ? 'w-64' : 'w-12',
      )}
    >
      <div className="flex h-16 items-center px-6">
        {open ? (
          <Link to="/">
            <Lockup />
          </Link>
        ) : null}
      </div>
      <nav aria-label={m.common_nav_label()} className="flex flex-col py-4">
        {navItems(me, useLocation({ select: (location) => location.pathname })).map(
          ({ link, label, icon: Icon }) => (
            <Tooltip key={link.to} content={label} side="right" disabled={open}>
              <Link
                {...link}
                className={cn(
                  'label-mono relative flex h-11 items-center gap-4 text-muted-foreground transition-colors hover:text-ink focus-visible:-outline-offset-1 aria-[current=page]:text-ink aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-0 aria-[current=page]:before:left-0 aria-[current=page]:before:w-px aria-[current=page]:before:bg-signal',
                  open ? 'px-6' : 'justify-center',
                )}
              >
                <Icon aria-hidden className="size-4 shrink-0" />
                <span className={open ? undefined : 'sr-only'}>{label}</span>
              </Link>
            </Tooltip>
          ),
        )}
      </nav>
    </aside>
  )
}
