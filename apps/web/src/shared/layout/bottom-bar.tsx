import { m } from '@learnia/i18n/messages'
import { Link, useLocation } from '@tanstack/react-router'
import { MenuIcon, XIcon } from 'lucide-react'
import { Dialog } from 'radix-ui'
import { useState } from 'react'
import type { Me } from '../auth/session'
import { signOut } from '../auth/sign-out'
import { Button } from '../ui/button'
import { Lockup } from './lockup'
import { navItems } from './nav'

const itemClass =
  'relative flex flex-1 items-center justify-center text-muted-foreground transition-colors focus-visible:-outline-offset-1 aria-[current=page]:text-ink aria-[current=page]:before:absolute aria-[current=page]:before:inset-x-0 aria-[current=page]:before:-top-px aria-[current=page]:before:h-px aria-[current=page]:before:bg-signal'

export function BottomBar({ me }: { me: Me }) {
  const [open, setOpen] = useState(false)
  const items = navItems(me, useLocation({ select: (location) => location.pathname }))
  return (
    <nav
      aria-label={m.common_nav_label()}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)] xl:hidden"
    >
      <div className="flex h-16">
        {items
          .filter((item) => item.bar)
          .map(({ link, label, icon: Icon }) => (
            <Link key={link.to} {...link} className={itemClass}>
              <Icon aria-hidden className="size-5" />
              <span className="sr-only">{label}</span>
            </Link>
          ))}
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger className={itemClass}>
            <MenuIcon aria-hidden className="size-5" />
            <span className="sr-only">{m.common_nav_menu()}</span>
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-canvas duration-300 ease-out-expo focus:outline-none data-[state=open]:animate-in data-[state=open]:fade-in xl:hidden"
            >
              <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5 md:px-12">
                <Lockup />
                <Dialog.Title className="sr-only">{m.common_nav_menu()}</Dialog.Title>
                <Dialog.Close className="-m-3 p-3 text-soft">
                  <XIcon aria-hidden className="size-5" />
                  <span className="sr-only">{m.common_close()}</span>
                </Dialog.Close>
              </div>
              <ul className="flex flex-1 flex-col justify-center px-5 py-8 md:px-12">
                {items.map(({ link, label }, index) => (
                  <li key={link.to}>
                    <Link
                      {...link}
                      onClick={() => setOpen(false)}
                      className="group type-heading flex items-baseline gap-5 py-3 text-soft aria-[current=page]:text-ink"
                    >
                      <span
                        aria-hidden
                        className="label-mono text-faint group-aria-[current=page]:text-signal"
                      >
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between gap-6 border-t border-line px-5 py-6 md:px-12">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="truncate text-base">{me.user.name}</span>
                  <span className="truncate font-mono text-[11px] text-muted-foreground">
                    {me.user.email}
                  </span>
                </div>
                <Button variant="outline" size="sm" onClick={() => void signOut()}>
                  {m.common_sign_out()}
                </Button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
    </nav>
  )
}
