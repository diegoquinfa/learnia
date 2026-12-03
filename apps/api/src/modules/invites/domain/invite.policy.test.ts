import { DomainError, ERROR_CODES } from '@learnia/domain'
import { describe, expect, it } from 'vitest'
import {
  assertCanRevokeInvite,
  assertInviteUsable,
  generateInviteToken,
  hashInviteToken,
  resolveCreateInvitePolicy,
  type InviteRecord,
} from './invite.policy'

const now = new Date('2026-12-02T12:00:00.000Z')

function makeInvite(overrides: Partial<InviteRecord> = {}): InviteRecord {
  return {
    id: 'inv-1',
    tokenHash: 'abc',
    courseId: null,
    programId: null,
    instanceRole: 'learner',
    courseRole: null,
    canInvite: false,
    createdByUserId: 'admin-1',
    maxUses: 5,
    usesCount: 0,
    expiresAt: new Date('2026-12-09T12:00:00.000Z'),
    revokedAt: null,
    createdAt: now,
    ...overrides,
  }
}

describe('invite.policy', () => {
  it('generates URL-safe tokens and deterministic SHA-256 hex hashes', async () => {
    const token = generateInviteToken()
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/)
    const hash1 = await hashInviteToken(token)
    const hash2 = await hashInviteToken(token)
    expect(hash1).toMatch(/^[0-9a-f]{64}$/)
    expect(hash1).toBe(hash2)
    expect(hash1).not.toBe(token)
  })

  it('rejects missing, revoked, expired, and exhausted invites with typed errors', () => {
    expect(() => assertInviteUsable(null, now)).toThrowError(
      new DomainError(ERROR_CODES.INVITE_NOT_FOUND, 404),
    )
    expect(() =>
      assertInviteUsable(makeInvite({ revokedAt: now }), now),
    ).toThrowError(new DomainError(ERROR_CODES.INVITE_REVOKED, 410))
    expect(() =>
      assertInviteUsable(
        makeInvite({ expiresAt: new Date('2026-12-02T11:59:59.000Z') }),
        now,
      ),
    ).toThrowError(new DomainError(ERROR_CODES.INVITE_EXPIRED, 410))
    expect(() =>
      assertInviteUsable(makeInvite({ maxUses: 2, usesCount: 2 }), now),
    ).toThrowError(
      new DomainError(ERROR_CODES.INVITE_MAX_USES_REACHED, 410, { maxUses: 2 }),
    )
  })

  it('restricts instance invites to super_admin only', () => {
    expect(
      resolveCreateInvitePolicy({
        actorRole: 'super_admin',
        courseId: null,
        membership: null,
        requestedInstanceRole: 'creator',
      }),
    ).toEqual({ instanceRole: 'creator', courseRole: null, canInvite: false })

    expect(() =>
      resolveCreateInvitePolicy({
        actorRole: 'creator',
        courseId: null,
        membership: null,
      }),
    ).toThrowError(new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403))
  })

  it('allows student with canInvite to invite students only, preventing privilege escalation', () => {
    const studentWithFlag = {
      courseId: 'c-1',
      userId: 'u-1',
      role: 'student' as const,
      canInvite: true,
    }

    expect(
      resolveCreateInvitePolicy({
        actorRole: 'learner',
        courseId: 'c-1',
        membership: studentWithFlag,
      }),
    ).toEqual({ instanceRole: 'learner', courseRole: 'student', canInvite: false })

    expect(() =>
      resolveCreateInvitePolicy({
        actorRole: 'learner',
        courseId: 'c-1',
        membership: studentWithFlag,
        requestedCourseRole: 'editor',
      }),
    ).toThrowError(new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403))

    expect(() =>
      resolveCreateInvitePolicy({
        actorRole: 'learner',
        courseId: 'c-1',
        membership: { ...studentWithFlag, canInvite: false },
      }),
    ).toThrowError(new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403))
  })

  it('allows super_admin, invite creator, or course owner/editor to revoke', () => {
    const courseInvite = makeInvite({
      courseId: 'c-1',
      createdByUserId: 'student-1',
    })

    expect(() =>
      assertCanRevokeInvite({
        managesProgram: false,
        actorId: 'student-1',
        actorRole: 'learner',
        invite: courseInvite,
        membership: null,
      }),
    ).not.toThrow()

    expect(() =>
      assertCanRevokeInvite({
        managesProgram: false,
        actorId: 'editor-1',
        actorRole: 'creator',
        invite: courseInvite,
        membership: {
          courseId: 'c-1',
          userId: 'editor-1',
          role: 'editor',
          canInvite: true,
        },
      }),
    ).not.toThrow()

    expect(() =>
      assertCanRevokeInvite({
        managesProgram: false,
        actorId: 'stranger',
        actorRole: 'learner',
        invite: courseInvite,
        membership: null,
      }),
    ).toThrowError(new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403))
  })
})
