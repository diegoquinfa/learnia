import { describe, expect, it } from 'vitest'
import { inviteFormSchema, inviteStatus, toInviteBody, type Invite } from './invite'

const now = Date.parse('2026-01-10T00:00:00.000Z')
const invite: Invite = {
  id: 'i1',
  instanceRole: 'learner',
  maxUses: 2,
  usesCount: 1,
  expiresAt: '2026-01-11T00:00:00.000Z',
  revokedAt: null,
}

describe('inviteStatus', () => {
  it.each([
    ['active', {}],
    ['used_up', { usesCount: 2 }],
    ['expired', { expiresAt: '2026-01-10T00:00:00.000Z', usesCount: 2 }],
    [
      'revoked',
      { revokedAt: '2026-01-09T00:00:00.000Z', expiresAt: '2026-01-09T12:00:00.000Z' },
    ],
  ] as const)('is %s', (status, patch) => {
    expect(inviteStatus({ ...invite, ...patch }, now)).toBe(status)
  })
})

describe('invite form', () => {
  const value = { instanceRole: 'creator', maxUses: '5', expiresInDays: '7' } as const

  it.each(['', '0', '-1', '1.5', '1001', 'abc'])('rejects %j uses', (maxUses) => {
    expect(inviteFormSchema.safeParse({ ...value, maxUses }).success).toBe(false)
  })

  it.each(['1', '1000'])('accepts %s uses', (maxUses) => {
    expect(inviteFormSchema.safeParse({ ...value, maxUses }).success).toBe(true)
  })

  it('sends numbers and hours to the API', () => {
    expect(toInviteBody(value)).toEqual({
      instanceRole: 'creator',
      maxUses: 5,
      expiresInHours: 168,
    })
  })
})
