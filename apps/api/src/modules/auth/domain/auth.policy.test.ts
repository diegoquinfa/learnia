import { DomainError, ERROR_CODES } from '@learnia/domain'
import { describe, expect, it } from 'vitest'
import { getMeUseCase } from '../application/get-me.use-case'
import { normalizeInstanceRole, resolveNewUserRole } from './auth.policy'

describe('auth.policy', () => {
  it('promotes the very first user to super_admin even in invite_only mode', () => {
    const role = resolveNewUserRole({
      existingUserCount: 0,
      registrationMode: 'invite_only',
    })
    expect(role).toBe('super_admin')
  })

  it('rejects public sign-up when instance already has users and is invite_only', () => {
    expect(() =>
      resolveNewUserRole({
        existingUserCount: 1,
        registrationMode: 'invite_only',
      }),
    ).toThrow(DomainError)

    try {
      resolveNewUserRole({
        existingUserCount: 1,
        registrationMode: 'invite_only',
      })
    } catch (error) {
      expect(error).toBeInstanceOf(DomainError)
      expect((error as DomainError).code).toBe(ERROR_CODES.AUTH_REGISTRATION_CLOSED)
      expect((error as DomainError).status).toBe(403)
    }
  })

  it('assigns invitedRole when invite is present', () => {
    expect(
      resolveNewUserRole({
        existingUserCount: 2,
        registrationMode: 'invite_only',
        invitedRole: 'creator',
      }),
    ).toBe('creator')
  })

  it('assigns learner in open registration mode', () => {
    expect(
      resolveNewUserRole({
        existingUserCount: 3,
        registrationMode: 'open',
      }),
    ).toBe('learner')
  })

  it('normalizes unknown or empty roles safely to learner', () => {
    expect(normalizeInstanceRole('super_admin')).toBe('super_admin')
    expect(normalizeInstanceRole('creator')).toBe('creator')
    expect(normalizeInstanceRole('unknown')).toBe('learner')
    expect(normalizeInstanceRole(null)).toBe('learner')
  })
})

describe('getMeUseCase', () => {
  it('computes capabilities from instanceRole and AI config flags', () => {
    const adminMe = getMeUseCase({
      user: {
        id: 'u1',
        email: 'admin@learnia.dev',
        name: 'Admin',
        image: null,
        instanceRole: 'super_admin',
      },
      hasUserAiConfig: false,
      hasInstanceAiConfig: true,
    })
    expect(adminMe.capabilities).toEqual({
      canCreateCourses: true,
      canManageInstance: true,
      canAccessStudio: true,
      hasInAppAi: true,
    })

    const learnerMe = getMeUseCase({
      user: {
        id: 'u2',
        email: 'learner@learnia.dev',
        name: 'Learner',
        image: null,
        instanceRole: 'learner',
      },
      hasUserAiConfig: false,
      hasInstanceAiConfig: false,
    })
    expect(learnerMe.capabilities).toEqual({
      canCreateCourses: false,
      canManageInstance: false,
      canAccessStudio: false,
      hasInAppAi: false,
    })

    const editorLearnerMe = getMeUseCase({
      user: {
        id: 'u3',
        email: 'editor@learnia.dev',
        name: 'Editor',
        image: null,
        instanceRole: 'learner',
      },
      hasUserAiConfig: false,
      hasInstanceAiConfig: false,
      hasEditableCourse: true,
    })
    expect(editorLearnerMe.capabilities.canAccessStudio).toBe(true)
  })
})
