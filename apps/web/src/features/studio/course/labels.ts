import type { CourseRole } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'

export function courseRoleName(role: CourseRole): string {
  switch (role) {
    case 'owner':
      return m.studio_role_owner()
    case 'editor':
      return m.studio_role_editor()
    case 'student':
      return m.studio_role_student()
  }
}

/** UTC so the server and the browser render the same day. */
export function formatDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(iso),
  )
}
