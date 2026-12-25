import { QueryClient } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { api } from '#/shared/api/client'
import { inviteKeys } from '#/shared/invites'
import { invitesQuery } from './members.queries'
import { programMembersQuery, programQuery } from './programs.queries'

vi.mock('#/shared/api/client', () => ({ api: { get: vi.fn() } }))

it('keeps raw program IDs in cache keys and encodes them in request paths', async () => {
  vi.mocked(api.get).mockResolvedValue({})
  const client = new QueryClient()

  await client.fetchQuery(programQuery('p/&?'))
  expect(api.get).toHaveBeenLastCalledWith('/programs/p%2F%26%3F')
  await client.fetchQuery(programMembersQuery('p/&?'))
  expect(api.get).toHaveBeenLastCalledWith('/programs/p%2F%26%3F/members')

  const invites = invitesQuery({ programId: 'p/&?' })
  expect(invites.queryKey).toEqual(inviteKeys.program('p/&?'))
  await client.fetchQuery(invites)
  expect(api.get).toHaveBeenLastCalledWith('/invites?programId=p%2F%26%3F')
})
