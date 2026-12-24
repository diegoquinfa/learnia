import { m } from '@learnia/i18n/messages'
import { linkOptions } from '@tanstack/react-router'
import { BookOpenIcon, LibraryIcon, SettingsIcon, ShieldIcon } from 'lucide-react'
import type { Me } from '../auth/session'

/** Every destination this user can open, in order. `bar`: also in the mobile bottom bar. */
export function navItems(me: Me, pathname: string) {
  return [
    {
      link: linkOptions({ to: '/', activeOptions: { exact: true } }),
      label: m.common_nav_learning(),
      icon: BookOpenIcon,
      bar: true,
      show: true,
    },
    {
      link: linkOptions({
        to: '/courses',
        // The editors under `/studio` belong to Courses.
        'aria-current': pathname.startsWith('/studio/') ? 'page' : undefined,
      }),
      label: m.common_nav_courses(),
      icon: LibraryIcon,
      bar: true,
      show: true,
    },
    {
      link: linkOptions({ to: '/admin' }),
      label: m.common_nav_admin(),
      icon: ShieldIcon,
      bar: false,
      show: me.capabilities.canManageInstance,
    },
    {
      link: linkOptions({ to: '/settings' }),
      label: m.common_nav_settings(),
      icon: SettingsIcon,
      bar: false,
      show: true,
    },
  ].filter((item) => item.show)
}
