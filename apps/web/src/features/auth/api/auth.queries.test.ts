import { ERROR_CODES } from '@learnia/domain'
import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { ApiError, api } from '#/shared/api/client'
import { authKeys } from './auth.keys'
import { acceptInvite, inviteMembershipQuery, inviteQuery, oauthClientQuery } from './auth.queries'

vi.mock('#/shared/api/client', () => ({
  ApiError: class extends Error {
    constructor(
      readonly code: string,
      readonly status: number,
    ) {
      super(code)
    }
  },
  api: { get: vi.fn(), post: vi.fn() },
}))

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
const token = 'invite/with?reserved#characters'
const encodedToken = 'invite%2Fwith%3Freserved%23characters'

it('keeps raw invite tokens in the cache key and encodes them for preview and acceptance', async () => {
  const preview = { valid: true, courseId: 'course-1' }
  vi.mocked(api.get).mockResolvedValueOnce(preview)
  const query = inviteQuery(token)
  expect(query.queryKey).toEqual(authKeys.invitePreview(token))
  expect(query.queryKey).toEqual(['invite-preview', token])
  expect(await client().fetchQuery(query)).toBe(preview)
  expect(api.get).toHaveBeenLastCalledWith(`/invites/${encodedToken}`)

  const account = { name: 'Test user', email: 'test@example.com', password: 'example-password' }
  const joined = { courseId: 'course-1' }
  vi.mocked(api.post).mockResolvedValueOnce(joined)
  expect(await acceptInvite(token, account)).toBe(joined)
  expect(api.post).toHaveBeenLastCalledWith(`/invites/${encodedToken}/accept`, account)
})

it('returns unusable invite errors as data and propagates other errors', async () => {
  const expired = new ApiError(ERROR_CODES.INVITE_EXPIRED, 410)
  const failure = new Error('Network failure')
  vi.mocked(api.get).mockRejectedValueOnce(expired).mockRejectedValueOnce(failure)
  const query = inviteQuery(token)
  expect(await client().fetchQuery(query)).toEqual({
    valid: false,
    code: ERROR_CODES.INVITE_EXPIRED,
  })
  await expect(client().fetchQuery(query)).rejects.toBe(failure)
})

it('caches membership independently for each course', async () => {
  const cached = client()
  const member = inviteMembershipQuery('course-1')
  const nonMember = inviteMembershipQuery('course-2')
  const courses = { courses: [{ id: 'course-1' }] }
  vi.mocked(api.get).mockResolvedValueOnce(courses).mockResolvedValueOnce(courses)
  expect(member.queryKey).toEqual(authKeys.inviteMembership('course-1'))
  expect(member.queryKey).toEqual(['invite-membership', 'course-1'])
  expect(await cached.fetchQuery(member)).toBe(true)
  expect(await cached.fetchQuery(nonMember)).toBe(false)
  expect(api.get).toHaveBeenLastCalledWith('/courses')
})

it('lets someone with program access accept a direct course invite', async () => {
  vi.mocked(api.get).mockResolvedValueOnce({ courses: [{ id: 'course-1', viaProgram: true }] })
  expect(await client().fetchQuery(inviteMembershipQuery('course-1'))).toBe(false)
})

it('keeps the OAuth client ID in the key and encodes it in the URL', async () => {
  const clientId = 'a&scope=b#fragment'
  const query = oauthClientQuery(clientId)
  const oauthClient = { client_name: 'Test application' }
  vi.mocked(api.get).mockResolvedValueOnce(oauthClient)
  expect(query.queryKey).toEqual(authKeys.oauthClient(clientId))
  expect(query.queryKey).toEqual(['oauth-client', clientId])
  expect(await client().fetchQuery(query)).toBe(oauthClient)
  expect(api.get).toHaveBeenLastCalledWith(
    '/auth/oauth2/public-client?client_id=a%26scope%3Db%23fragment',
  )
})

it.each([400, 404])('treats OAuth client HTTP %i as a missing client', async (status) => {
  vi.mocked(api.get).mockRejectedValueOnce(new ApiError(ERROR_CODES.INTERNAL_ERROR, status))
  expect(await client().fetchQuery(oauthClientQuery('missing'))).toBeNull()
})
