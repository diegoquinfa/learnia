import type { CourseRole } from '@learnia/domain'
import type { Me } from '#/shared/auth/session'

/** Mirrors the API rule, which is the one that counts. */
export function canEdit(me: Me, myRole: CourseRole | null): boolean {
  return me.capabilities.canManageInstance || myRole === 'owner' || myRole === 'editor'
}
