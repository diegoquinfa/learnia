import { m } from '@learnia/i18n/messages'
import { linkOptions } from '@tanstack/react-router'
import {
  BookOpenIcon,
  LibraryIcon,
  PencilRulerIcon,
  SettingsIcon,
  ShieldIcon,
} from 'lucide-react'
import { canAccessStudio, type Me } from '../auth/session'

/** Every destination this user can open, in order. `bar`: also in the mobile bottom bar. */
export function navItems(me: Me) {
  return [
    {
      link: linkOptions({ to: '/', activeOptions: { exact: true } }),
      label: m.common_nav_learning(),
      icon: BookOpenIcon,
      bar: true,
      show: true,
    },
    {
      link: linkOptions({ to: '/courses' }),
      label: m.common_nav_courses(),
      icon: LibraryIcon,
      bar: true,
      show: true,
    },
    {
      link: linkOptions({ to: '/studio' }),
      label: m.common_nav_studio(),
      icon: PencilRulerIcon,
      bar: true,
      show: canAccessStudio(me),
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
