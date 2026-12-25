import { m } from '@learnia/i18n/messages'
import type { CourseRole } from '@learnia/domain'

export function roleLabel(role: CourseRole | null): string {
  if (role === 'owner') return m.learning_role_owner()
  if (role === 'editor') return m.learning_role_editor()
  if (role === 'student') return m.learning_role_student()
  return m.learning_role_none()
}
