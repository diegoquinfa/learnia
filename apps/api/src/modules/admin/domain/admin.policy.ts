import { DomainError, ERROR_CODES, type InstanceRole } from '@learnia/domain'

export function assertCanModifyUser(targetRole: InstanceRole): void {
  if (targetRole === 'super_admin') {
    throw new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403)
  }
}
