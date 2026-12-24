import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { LogOutIcon, PanelLeftIcon, PlusIcon, SettingsIcon } from 'lucide-react'
import type { Me } from '../auth/session'
import { signOut } from '../auth/sign-out'
import { Button } from '../ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'
import { Lockup } from './lockup'

function initials(name: string): string {
  const words = name.trim().split(/\s+/)
  return [words[0], words.length > 1 ? words.at(-1) : undefined]
    .map((word) => Array.from(word ?? '')[0] ?? '')
    .join('')
    .toUpperCase()
}

export function TopBar({
  me,
  railOpen,
  onToggleRail,
}: {
  me: Me
  railOpen: boolean
  onToggleRail: () => void
}) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-canvas px-5 md:px-12 xl:px-6">
      <Link to="/" className="xl:hidden">
        <Lockup />
      </Link>
      <Button
        variant="ghost"
        size="icon"
        className="-ml-3 hidden xl:inline-flex"
        aria-expanded={railOpen}
        aria-keyshortcuts="Control+B Meta+B"
        onClick={onToggleRail}
      >
        <PanelLeftIcon aria-hidden />
        <span className="sr-only">{m.common_toggle_rail()}</span>
      </Button>
      <div className="hidden items-center gap-4 xl:flex">
        {me.capabilities.canCreateCourses ? (
          <Button asChild size="sm">
            <Link to="/courses/new">
              <PlusIcon aria-hidden />
              {m.common_new_course()}
            </Link>
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger className="label-mono flex size-9 items-center justify-center border border-line-strong text-ink transition-colors hover:bg-surface">
            <span aria-hidden>{initials(me.user.name)}</span>
            <span className="sr-only">{m.common_account_menu()}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel className="flex max-w-72 flex-col gap-1">
              <span className="truncate text-sm text-ink">{me.user.name}</span>
              <span className="truncate font-mono text-[11px] text-muted-foreground">
                {me.user.email}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem asChild>
                <Link to="/settings">
                  <SettingsIcon aria-hidden />
                  {m.common_nav_settings()}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void signOut()}>
                <LogOutIcon aria-hidden />
                {m.common_sign_out()}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
