import {
  DomainError,
  ERROR_CODES,
  instanceRoleSchema,
  type InstanceRole,
  type RegistrationMode,
} from '@learnia/domain'

export type AuthUser = {
  id: string
  email: string
  name: string
  image: string | null
  instanceRole: InstanceRole
}

export function normalizeInstanceRole(
  rawRole: string | null | undefined,
): InstanceRole {
  const parsed = instanceRoleSchema.safeParse(rawRole)
  return parsed.success ? parsed.data : 'learner'
}

export function resolveNewUserRole(params: {
  existingUserCount: number
  registrationMode: RegistrationMode
  invitedRole?: Exclude<InstanceRole, 'super_admin'>
}): InstanceRole {
  if (params.existingUserCount === 0) {
    return 'super_admin'
  }

  if (params.invitedRole) {
    return params.invitedRole
  }

  if (params.registrationMode === 'open') {
    return 'learner'
  }

  throw new DomainError(ERROR_CODES.AUTH_REGISTRATION_CLOSED, 403)
}
