import type { InstanceRole } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { getLocale } from '#/shared/i18n/locale'
import type { AssignableRole } from '../api/admin.queries'

export function roleLabel(role: InstanceRole): string {
  return {
    super_admin: m.admin_role_super_admin,
    creator: m.admin_role_creator,
    learner: m.admin_role_learner,
  }[role]()
}

export function roleOptions(): Array<{ value: AssignableRole; label: string }> {
  return (['learner', 'creator'] as const).map((value) => ({
    value,
    label: roleLabel(value),
  }))
}

// UTC, so the server and the browser render the same text.
export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat(getLocale(), {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(iso))
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat(getLocale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'UTC',
    timeZoneName: 'short',
  }).format(new Date(iso))
}
