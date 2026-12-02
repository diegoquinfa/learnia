import { DomainError, ERROR_CODES } from '@learnia/domain'
import { describe, expect, it } from 'vitest'
import {
  assertCanCreateCourse,
  assertCanDeleteCourse,
  assertCanEditCourse,
  assertCanReadCourse,
} from './course.policy'

describe('course.policy', () => {
  it('allows super_admin and creator to create courses, rejects learner', () => {
    expect(() => assertCanCreateCourse('super_admin')).not.toThrow()
    expect(() => assertCanCreateCourse('creator')).not.toThrow()
    expect(() => assertCanCreateCourse('learner')).toThrowError(
      new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403),
    )
  })

  it('requires course membership (or super_admin) to read a course', () => {
    expect(() =>
      assertCanReadCourse({ actorRole: 'learner', courseRole: 'student' }),
    ).not.toThrow()
    expect(() =>
      assertCanReadCourse({ actorRole: 'super_admin', courseRole: null }),
    ).not.toThrow()
    expect(() =>
      assertCanReadCourse({ actorRole: 'creator', courseRole: null }),
    ).toThrowError(new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403))
  })

  it('allows owner, editor, and super_admin to edit; blocks student', () => {
    expect(() =>
      assertCanEditCourse({ actorRole: 'creator', courseRole: 'owner' }),
    ).not.toThrow()
    expect(() =>
      assertCanEditCourse({ actorRole: 'learner', courseRole: 'editor' }),
    ).not.toThrow()
    expect(() =>
      assertCanEditCourse({ actorRole: 'learner', courseRole: 'student' }),
    ).toThrowError(new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403))
  })

  it('allows only owner and super_admin to delete a course', () => {
    expect(() =>
      assertCanDeleteCourse({ actorRole: 'creator', courseRole: 'owner' }),
    ).not.toThrow()
    expect(() =>
      assertCanDeleteCourse({ actorRole: 'super_admin', courseRole: null }),
    ).not.toThrow()
    expect(() =>
      assertCanDeleteCourse({ actorRole: 'creator', courseRole: 'editor' }),
    ).toThrowError(new DomainError(ERROR_CODES.COURSE_FORBIDDEN, 403))
  })
})
