import { m } from '@learnia/i18n/messages'
import { describe, expect, it } from 'vitest'
import { inviteFormSchema, toInviteBody } from './invite'

describe('invite form', () => {
  const value = { instanceRole: 'creator', maxUses: '5', expiresInDays: '7' } as const

  it('uses the admin message for invalid max uses', () => {
    const result = inviteFormSchema.safeParse({ ...value, maxUses: '1e2' })
    expect(result.error?.issues[0]).toMatchObject({
      path: ['maxUses'],
      message: m.admin_error_max_uses(),
    })
  })

  it('sends numbers and hours to the API', () => {
    expect(toInviteBody(inviteFormSchema.parse(value))).toEqual({
      instanceRole: 'creator',
      maxUses: 5,
      expiresInHours: 168,
    })
  })
})
