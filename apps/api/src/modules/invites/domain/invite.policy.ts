import {
  canInviteToCourse,
  DomainError,
  ERROR_CODES,
  type CourseRole,
  type InstanceRole,
} from '@learnia/domain'

export type InviteRecord = {
  id: string
  tokenHash: string
  courseId: string | null
  programId: string | null
  instanceRole: Exclude<InstanceRole, 'super_admin'>
  courseRole: Exclude<CourseRole, 'owner'> | null
  canInvite: boolean
  createdByUserId: string
  maxUses: number
  usesCount: number
  expiresAt: Date
  revokedAt: Date | null
  createdAt: Date
}

export type CourseMembership = {
  courseId: string
  userId: string
  role: CourseRole
  canInvite: boolean
}

export function generateInviteToken(): string {
  const bytes = new Uint8Array(24)
  crypto.getRandomValues(bytes)
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function hashInviteToken(token: string): Promise<string> {
  const data = new TextEncoder().encode(token)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
}

export function assertInviteNotRevokedOrExpired(
  invite: InviteRecord | null | undefined,
  now: Date = new Date(),
): asserts invite is InviteRecord {
  if (!invite) {
    throw new DomainError(ERROR_CODES.INVITE_NOT_FOUND, 404)
  }
  if (invite.revokedAt !== null) {
    throw new DomainError(ERROR_CODES.INVITE_REVOKED, 410)
  }
  if (invite.expiresAt.getTime() <= now.getTime()) {
    throw new DomainError(ERROR_CODES.INVITE_EXPIRED, 410)
  }
}

export function assertInviteUsable(
  invite: InviteRecord | null | undefined,
  now: Date = new Date(),
): asserts invite is InviteRecord {
  assertInviteNotRevokedOrExpired(invite, now)
  if (invite.usesCount >= invite.maxUses) {
    throw new DomainError(ERROR_CODES.INVITE_MAX_USES_REACHED, 410, {
      maxUses: invite.maxUses,
    })
  }
}

export function resolveCreateInvitePolicy(params: {
  actorRole: InstanceRole
  courseId: string | null
  membership: CourseMembership | null
  requestedInstanceRole?: Exclude<InstanceRole, 'super_admin'>
  requestedCourseRole?: Exclude<CourseRole, 'owner'>
  requestedCanInvite?: boolean
}): {
  instanceRole: Exclude<InstanceRole, 'super_admin'>
  courseRole: Exclude<CourseRole, 'owner'> | null
  canInvite: boolean
} {
  if (params.courseId === null) {
    if (params.actorRole !== 'super_admin') {
      throw new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403)
    }
    return {
      instanceRole: params.requestedInstanceRole ?? 'learner',
      courseRole: null,
      canInvite: false,
    }
  }

  const isSuperAdmin = params.actorRole === 'super_admin'
  const membership = params.membership

  if (
    !isSuperAdmin &&
    (!membership ||
      !canInviteToCourse({
        courseRole: membership.role,
        canInviteFlag: membership.canInvite,
      }))
  ) {
    throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
  }

  const isPrivilegedCourseManager =
    isSuperAdmin ||
    membership?.role === 'owner' ||
    membership?.role === 'editor'

  const courseRole = params.requestedCourseRole ?? 'student'
  const canInvite = params.requestedCanInvite ?? false

  if (!isPrivilegedCourseManager && (courseRole !== 'student' || canInvite)) {
    throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
  }

  return {
    instanceRole: 'learner',
    courseRole,
    canInvite,
  }
}

export function assertCanManageCourseInvites(params: {
  actorRole: InstanceRole
  membership: CourseMembership | null
}): void {
  if (params.actorRole === 'super_admin') return
  if (
    params.membership &&
    (params.membership.role === 'owner' || params.membership.role === 'editor')
  ) {
    return
  }
  throw new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403)
}

export function assertCanRevokeInvite(params: {
  actorId: string
  actorRole: InstanceRole
  invite: InviteRecord
  membership: CourseMembership | null
  managesProgram: boolean
}): void {
  if (params.actorRole === 'super_admin') return
  if (params.invite.createdByUserId === params.actorId) return
  if (params.invite.programId !== null && params.managesProgram) return
  if (
    params.invite.courseId !== null &&
    params.membership &&
    (params.membership.role === 'owner' || params.membership.role === 'editor')
  ) {
    return
  }
  throw new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403)
}
