import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { globalInvitesQuery } from '../../features/admin/api/admin.queries'
import { invitesQuery } from '../../features/studio/api/members.queries'
import {
  invalidateInstanceInvites,
  invalidateInvites,
  inviteMaxUsesSchema,
  inviteStatus,
} from './index'

vi.mock('#/shared/api/client', () => ({ api: {} }))

describe('invite status', () => {
  const expiry = '2026-01-10T00:00:00.000Z'
  const now = Date.parse(expiry)
  const invite = {
    revokedAt: null,
    expiresAt: '2026-01-11T00:00:00.000Z',
    usesCount: 1,
    maxUses: 2,
  }

  it.each([
    ['active', {}],
    ['used_up', { usesCount: 2 }],
    ['expired', { expiresAt: expiry, usesCount: 2 }],
    ['revoked', { revokedAt: expiry, expiresAt: expiry, usesCount: 2 }],
  ] as const)('returns %s', (status, patch) => {
    expect(inviteStatus({ ...invite, ...patch }, now)).toBe(status)
  })
})

describe('invite max uses', () => {
  const schema = inviteMaxUsesSchema(() => 'Invalid number of uses')

  it.each(['1', '1000', '005'])('keeps valid form input %j as a string', (value) => {
    expect(schema.parse(value)).toBe(value)
  })

  it.each(['', '0', '-1', '+1', '1.0', '1001', 'abc', '1e2', '0x10', ' 1', '1\n'])(
    "rejects %j with the caller's validation message",
    (value) => {
      expect(schema.safeParse(value).error?.issues[0]?.message).toBe('Invalid number of uses')
    },
  )
})

describe('invite query keys and invalidation', () => {
  const course = invitesQuery({ courseId: 'course-1' }).queryKey
  const otherCourse = invitesQuery({ courseId: 'course-2' }).queryKey
  const instance = globalInvitesQuery.queryKey
  const keys = [course, otherCourse, instance, ['courses', 'course-1']] as const

  it('roots the studio and admin list keys in the invite resource', () => {
    expect(course).toEqual(['invites', 'course', 'course-1'])
    expect(instance).toEqual(['invites', 'instance'])
  })

  it.each([
    ['course', course, (client: QueryClient) => invalidateInvites(client, { courseId: 'course-1' })],
    ['instance', instance, invalidateInstanceInvites],
  ] as const)('invalidates only the %s invite list', async (_, target, invalidate) => {
    const client = new QueryClient()
    for (const key of keys) client.setQueryData(key, { invites: [] })

    await invalidate(client)

    for (const key of keys) {
      expect(client.getQueryState(key)?.isInvalidated).toBe(key === target)
    }
  })
})
